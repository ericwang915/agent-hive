// Chat window: timeline, Changes tab, approval cards, composer
'use strict'
const $ = s => document.querySelector(s)
const ID = new URLSearchParams(location.search).get('id')
const EMBED = new URLSearchParams(location.search).has('embed') && window !== window.top          // inside the main window, on the bee's page
if (EMBED) document.documentElement.classList.add('embed')
document.documentElement.classList.add('on-chat')
let S = { engines: [], home: '', agents: [] }, A = null, tab = 'chat', atts = [], changesData = null, changesLoading = false
const el = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d }
const eng = () => S.engines.find(e => e.id === A.engine) || { id: A.engine, label: A.engine, models: [], template: null }
const act = (name, text, opts) => call('action', ID, name, text, opts)
const hmTime = t => hmOf(new Date(t))
const find1 = id => S.agents.find(a => a.id === id) || S.court.find(a => a.id === id) || S.hosts.find(a => a.id === id) || (S.chats || []).find(c => c.id === id)      // this page shows a bee's Home Chat, or one of its other chats
const beeId1 = () => A.bee || A.id
const baseDir = () => A.sessionCwd || A.workspace
const isLead = () => Team.isLead(S.agents, A)

// ───────── Timeline ─────────
let tl = $('#tl')
const pane = $('#pane-chat')
// A chat that is not on screen has no size: it is where the user left it, and goes to its end when it comes back (chatplus.js)
const nearBottom = () => (away() ? pinned : pane.scrollHeight - pane.scrollTop - pane.clientHeight < 120)
const toBottom = () => { if (away()) pinned = true; else pane.scrollTop = pane.scrollHeight }
const WHY = { event: () => 'Event', squad: e => `Squad job from ${e.from || 'the group'}`, queen: () => 'From Queen', room: () => 'From group', schedule: () => 'Scheduled', resume: () => 'Auto-resume', bee: e => `From ${e.from || 'another bee'}`, handoff: e => `Taken over from ${e.from || 'the bee before'}`, feedback: e => `Review from ${e.from || 'Reviewer'}` }
const IMG_RE = /(?<![\w:/.~-])((?:~\/|\.{0,2}\/)?[\w\-.@\u4e00-\u9fa5]+(?:\/[\w\-.@\u4e00-\u9fa5]+)*\.(?:png|jpe?g|gif|webp|svg))(?![\w/])/gi

function galleryOf(text, html, stamp) {
  const seen = new Set(), out = []
  for (const mm of String(text).matchAll(IMG_RE)) {
    const p = resolvePath(mm[1], baseDir(), S.home)
    if (seen.has(p) || html.includes(esc(fileUrl(p)))) continue
    seen.add(p); out.push(p)
    if (out.length >= 8) break
  }
  if (!out.length) return null
  const g = el('gallery' + (out.length === 1 ? ' one' : ''))
  for (const p of out) {
    const img = document.createElement('img')
    img.src = fileUrl(p) + (stamp ? '?' + stamp : ''); img.dataset.img = p; img.title = p      // the stamp shows a re-made image, not the cached one
    img.addEventListener('error', () => { img.remove(); g.classList.toggle('one', g.children.length === 1); if (!g.children.length) g.remove() })      // missing paths leave no empty frame
    g.appendChild(img)
  }
  return g
}

// Paths written in the conversation become clickable once the main process confirms something is there
const PATHISH = /^(?:~\/|\.{0,2}\/)?[\w\-.@+\u4e00-\u9fa5]+(?:\/[\w\-.@+ \u4e00-\u9fa5]+)*\/?(?::\d+(?::\d+)?)?$/
let fpQueue = [], fpTimer = null
function markPaths(node) {
  for (const c of node.querySelectorAll('.md code')) {
    const t = c.textContent.trim()
    if (!c.closest('pre') && t.length < 300 && /[/.]/.test(t) && PATHISH.test(t)) c.dataset.fp = t
  }
  for (const a of node.querySelectorAll('.md a')) {
    let h = a.getAttribute('href') || ''
    if (!h || h.startsWith('#') || (/^[a-z][a-z0-9+.-]*:/i.test(h) && !/^file:/i.test(h))) continue
    try { h = decodeURIComponent(h) } catch {}
    a.dataset.fp = h; a.removeAttribute('target')
  }
  queuePaths(node)
}
function queuePaths(node) {
  fpQueue.push(...[...node.querySelectorAll('[data-fp]')].filter(n => !n._loc))
  if (fpQueue.length && !fpTimer) fpTimer = setTimeout(flushPaths, 40)
}
async function flushPaths() {
  const els = fpQueue.splice(0, 400)
  const r = await hive.call('locate', ID, els.map(n => n.dataset.fp))
  fpTimer = fpQueue.length ? setTimeout(flushPaths, 40) : null
  if (!Array.isArray(r)) return
  els.forEach((n, i) => {
    if (!r[i]) return
    n._loc = r[i]; n.classList.add('fp')
    n.title = `${r[i].rel || r[i].abs}\n${r[i].rel == null && r[i].dir ? 'Click to show in Finder' : 'Click to open · ⌘-click to show in Finder'}`
  })
}

// A reply that ends with a report for Queen (STATUS / SUMMARY lines): the reply, then a small label with the summary instead of those lines
function replyHtml(text) {
  const r = splitReport(text), v = !r && splitVerdict(text)
  if (v) return (v.body ? renderMd(v.body, baseDir(), S.home) : '') + verdictTag(v.ok)
  if (!r) return renderMd(text, baseDir(), S.home)
  const tag = `<span class="tagx s-${r.status}">${REPORT_LABEL[r.status]}</span>`
  if (!r.body) return (r.summary ? renderMd(r.summary, baseDir(), S.home) : '') + `<div class="report">${tag}</div>`
  const sum = esc(r.summary).replace(/`([^`\n]+)`/g, '<code>$1</code>')      // the summary is plain text apart from `code`
  return renderMd(r.body, baseDir(), S.home) + `<div class="report">${tag}${r.summary ? `<span class="rp-sum">${sum}</span>` : ''}</div>`
}

// A long reply is not put together anew for every few words: what stands before its last paragraphs is settled and left alone. It ends where Markdown
// starts afresh, at a heading or a plain paragraph after an empty line, outside a code block
function settledAt(s, from) {
  const lines = s.slice(from).split('\n')
  let at = from, pos = from, fence = ''
  for (let i = 0; i < lines.length - 1; i++) {            // the last line is still being written
    const f = /^\s*(```+|~~~+)/.exec(lines[i])
    if (f) fence = !fence ? f[1] : f[1][0] === fence[0] && f[1].length >= fence.length ? '' : fence
    else if (!fence && i && !lines[i - 1].trim() && /^(#{1,6} |[^\s#>|*+\-\d`~<=_[])/.test(lines[i])) at = pos
    pos += lines[i].length + 1
  }
  return at
}
function drawLive(md, text) {
  if (text.length < 3000 || splitReport(text) || splitVerdict(text)) { md._src = ''; md._n = 0; md.innerHTML = replyHtml(text); return }
  if (!md._src || !text.startsWith(md._src)) { md._src = ''; md._n = 0 }
  const add = s => { const t = document.createElement('template'); t.innerHTML = renderMd(s, baseDir(), S.home); md.append(t.content) }, at = settledAt(text, md._src.length)
  while (md.childNodes.length > md._n) md.lastChild.remove()
  if (at > md._src.length) { add(text.slice(md._src.length, at)); md._src = text.slice(0, at); md._n = md.childNodes.length }
  add(text.slice(at))
}
// The reply while it is being written; the finished message replaces it
let liveNode = null, thinking = false
function setLive(p) {
  const stick = nearBottom()
  thinking = !!(p && p.thinking)
  if (p && p.text) {
    if (!liveNode) { liveNode = el('step a live', '<div class="md"></div>'); tl.appendChild(liveNode) }
    drawLive(liveNode.querySelector('.md'), p.text)
  } else if (liveNode && !thinking) { liveNode.remove(); liveNode = null }
  updWorking()
  if (stick) toBottom()
}
// Edit and Write calls show what changed, like a diff
const diffLines = (s, sign, cls, max) => {
  const ls = String(s).replace(/\n$/, '').split('\n')
  return ls.slice(0, max).map(l => `<div class="${cls}">${sign} ${esc(l)}</div>`).join('') + (ls.length > max ? `<div class="h">… ${ls.length - max} more line${ls.length - max === 1 ? '' : 's'}</div>` : '')
}
function editDiff(name, i) {
  const pair = (o, n) => (o ? diffLines(o, '-', 'm', 30) : '') + (n ? diffLines(n, '+', 'p', 30) : '')
  const h = typeof i.old_string === 'string' && typeof i.new_string === 'string' ? pair(i.old_string, i.new_string)
    : Array.isArray(i.edits) ? i.edits.slice(0, 8).map(x => pair(String((x && x.old_string) || ''), String((x && x.new_string) || ''))).join('<div class="h">⋯</div>')
    : name === 'Write' && typeof i.content === 'string' ? diffLines(i.content, '+', 'p', 24) : ''
  return h ? `<div class="diff tdiff">${h}</div>` : ''
}

// ───────── Entries ─────────
const iconBtn = (a, icon, title) => `<button class="ib" data-ua="${a}" title="${title}">${ICON[icon]}</button>`
const ATT_MARK = '\n\nAttachments (read these paths directly):\n'
const attsOf = s => { const at = s.indexOf(ATT_MARK); return at < 0 ? { text: s, files: [] } : { text: s.slice(0, at), files: s.slice(at + ATT_MARK.length).split('\n').map(l => l.replace(/^- /, '').trim()).filter(Boolean) } }
const attsHtml = files => (files.length ? `<div class="u-att">${files.map(attTile).join('')}</div>` : '')
let older = 0, olderBusy = false                          // where the page shown starts, and whether an earlier one is being put in front of it
const lost = new Map()                                  // results whose call is on an earlier page, by the id of the call
function addEntry(e, live) {
  const stick = live && nearBottom()          // asks the page for its layout: once per entry would make a long conversation slow to open
  if (e.by && underHelper(e)) { if (live) { updWorking(); if (stick) toBottom() } return }
  if (live && liveNode && !e.sub) { liveNode.remove(); liveNode = null }
  const sub = e.sub ? ' sub' : ''
  $('#empty') && $('#empty').remove()
  let node = null
  switch (e.role) {
    case 'user': {
      const tag = WHY[e.why] ? `<span class="u-tag">${esc(WHY[e.why](e))}</span>` : '', { text, files } = attsOf(e.text), long = text.length > 600 || text.split('\n').length > 8
      const fb = e.why === 'feedback' && /^Review feedback from [^\n]+:\n\n([\s\S]*)\n\n(Revise the code based on this feedback\.[^\n]*)\s*$/.exec(text), said = fb ? renderMd((splitVerdict(fb[1]) || { body: fb[1] }).body, baseDir(), S.home) + `<p class="then">${esc(fb[2])}</p>` : ''          // what a reviewer wrote reads as it does in its own chat
      node = el('step user', `${tag}${attsHtml(files)}<div class="u-box${long ? ' clip' : ''}${said ? ' md' : ''}">${said || esc(text)}</div>${long ? '<button class="u-more" data-ua="more">Show the whole message</button>' : ''}
        <div class="acts1"><time title="${esc(new Date(e.t).toLocaleString())}">${hmTime(e.t)}</time>${iconBtn('copy', 'copy', 'Copy')}${iconBtn('quote', 'quote', 'Reply to this')}${iconBtn('fork', 'fork', 'Start another chat from here')}${iconBtn('back', 'undo', 'Go back to here and edit')}</div>`)
      node.dataset.t = e.t; node._text = text
      break
    }
    case 'assistant': {
      const html = replyHtml(e.text)
      node = el('step a' + sub, `<div class="md">${html}</div>`)
      node._text = e.text
      for (const pre of node.querySelectorAll('.md pre')) pre.insertAdjacentHTML('beforeend', iconBtn('code', 'copy', 'Copy'))
      const g = galleryOf(e.text, html, e.t)
      if (g) node.appendChild(g)
      markPaths(node)
      break
    }
    case 'tool': {
      if (isHelper(e)) { putTool(helpNode(e, crewNear(tl)), !!e.sub); break }
      const t = toolNode(e)
      putTool(t, !!e.sub)
      if (!olderBusy) stepsFrom(e)                        // an earlier page tells nothing about where its list stands now
      queuePaths(t)
      break
    }
    case 'think': putTool(thinkNode(e), false); break
    case 'out': {
      const help = helperOf(e.tid)
      if (help) { helpDone(help, e); break }
      const waiting = [...tl.querySelectorAll('.tool.wait:not(.help)')]
      const t = waiting.find(n => e.tid && n.dataset.tid === e.tid) || (e.tid ? [...tl.querySelectorAll('.tool')].reverse().find(n => n.dataset.tid === e.tid && !n.querySelector('.out:not(.cmd)')) : null) || waiting.find(n => !e.tid || !n.dataset.tid)
      if (t) {
        const text = String(e.text || '').trimEnd()
        toolDone(t, text, e.bad)
        queuePaths(t)          // a file this tool just created exists now
        if (text && !(t.querySelector('.tdiff') && text.length < 400 && !/error/i.test(text))) { t.appendChild(el('out', esc(text))); t.classList.remove('bare') }      // of an edit the diff says it already
        const run = t.closest('.runs'), g = run._pics || t.closest('.help') ? null : galleryOf(t.title + '\n' + text, '', e.t)      // pictures the tool made or read stay in sight, under its line
        if (g) { const box = el('pics'); box.appendChild(g); run._pics = true; run.after(box) }
      } else if (e.tid) lost.set(e.tid, e)
      break
    }
    case 'memory': node = memoryEntry(e); break
    case 'skill': node = skillEntry(e); break
    case 'shell': node = shellNode(e); if (live && sent[sent.length - 1] !== '!' + e.text) sent.push('!' + e.text); break
    case 'ask': node = el('sys q-asked', `Asked you: ${esc(e.text)}`); break
    case 'answer': { const { text, files } = attsOf(e.text); node = el('step user', `${attsHtml(files)}<div class="u-box">${esc(text)}</div>`); node._text = text; break }
    case 'limit': node = el('sys', `Usage limit reached. ${e.guess ? 'It did not say until when' : `It is over ${esc(midText(new Date(e.until)))}`}`); node.title = e.text || ''; break
    case 'error': node = el('note1 err', `${ICON.ask}<span class="grow">${esc(e.text)}</span>`); break
    case 'log': {
      const last = tl.lastElementChild
      if (last && last.classList.contains('logblk')) { last.textContent += '\n' + e.text; last.scrollTop = last.scrollHeight }
      else node = el('logblk', esc(e.text))
      break
    }
    case 'system': {
      const m = e.gate && /^(.*?\.)( .*)?$/s.exec(e.text), short = /^(Compacted\b|Context was full; compacted)/.test(e.text), going = /^(Compacting the conversation|This session holds |Context is \d+% full)/, last = () => { const n = tl.lastElementChild; return n && n.matches('.sys') && going.test(n.textContent) ? n : null }
      if (short || going.test(e.text)) while (last()) last().remove()          // of a compaction only the outcome stays
      node = el(e.cut || short ? 'cut' : 'sys', (m ? `<b class="gate-${esc(e.gate)}">${esc(m[1])}</b>${esc(m[2] || '')}` : esc(e.text)) + (e.to ? ` <button class="lnk" data-open="${esc(e.to)}">Open</button>` : ''))
      break
    }
    case 'run': {
      if (live) overAt = A.runStart
      const asked = [...tl.querySelectorAll('.step.user')].pop(), before = n => asked && n.compareDocumentPosition(asked) & 4          // left over from a round that was cut off without a word
      tl.querySelectorAll('.tool.wait').forEach(n => (n.matches('.help') ? helpDone(n, before(n) ? { bad: 'stopped' } : { t: e.t, bad: e.interrupted || e.stopped || e.signal || e.code ? 'stopped' : '' }) : toolDone(n)))
      const answer = foldWork(e), took = fmtDur(e.ms || 0), tok = e.tin || e.tout ? `${fmtTok(e.tin || 0)} in / ${fmtTok(e.tout || 0)} out` : '', cost = e.usd ? '$' + e.usd.toFixed(e.usd < 0.1 ? 3 : 2) : ''
      const end = e.stopped ? '' : e.interrupted ? `Interrupted after ${took}` : e.code ? `Ended with an error (exit ${e.code}) after ${took}` : e.code == null && e.signal ? `Ended (${e.signal}) after ${took}` : answer || (tl.lastElementChild && tl.lastElementChild.matches('.cut')) ? '' : `Done in ${took}`
      const made = e.files && e.files.length ? el('chg step', madeHtml(e)) : null
      if (made) (answer || tl).appendChild(made)
      if (answer) answer.appendChild(el('acts1', `${iconBtn('copy', 'copy', 'Copy')}${iconBtn('quote', 'quote', 'Reply to this')}${iconBtn('keep', 'book', 'Keep this answer in a wiki')}${iconBtn('forkall', 'fork', 'Continue in another chat')}${iconBtn('top', 'up', 'To the question')}<time>${[hmTime(e.t), took, cost, tok].filter(Boolean).map(esc).join(' · ')}</time>`))
      node = el('runline', esc(end)); node.hidden = !end
      if (live) { markLast(); loadChanges(true); refreshFiles(); if (tab === 'media') loadMedia(true) }
      break
    }
  }
  if (node) tl.appendChild(node)
  if (live && e.role === 'user' && !WHY[e.why] && node._text && sent[sent.length - 1] !== node._text) sent.push(node._text)
  if (live) { updWorking(); if (e.role === 'user') drawMarks(); if (stick || (e.role === 'user' && !WHY[e.why])) toBottom() }          // one's own message is gone to; a scheduled one does not take the reader away
}
const attTile = p => (IMG_EXT.test(p) ? `<img src="${esc(fileUrl(p))}" data-img="${esc(p)}" title="${esc(p)}" alt="">` : `<span class="u-file" data-fp="${esc(p)}" title="${esc(p)}">${ICON.doc}<span class="ell">${esc(baseOf(p))}</span></span>`)
// What a round changed in its folder, under its answer: a few files, the rest behind a button
const MADE = 4
function madeHtml(e) {
  const n = e.nfiles || e.files.length, sum = k => e.files.reduce((s, f) => s + (f[k] || 0), 0), cut = e.files.length > MADE + 1, nums = f => (f.add == null ? '' : `<span class="n">${f.add ? `<i>+${f.add}</i>` : ''}${f.del ? ` <u>−${f.del}</u>` : ''}</span>`)
  const row = (f, i) => { const at = f.file.lastIndexOf('/') + 1; return `<button class="chg-f${f.st === 'D' ? ' gone' : ''}" data-made="${esc(f.file)}"${cut && i >= MADE ? ' hidden' : ''}${f.st === 'D' ? ' disabled' : ''} title="${esc(f.file)}${f.st === 'D' ? ' · deleted' : f.st === 'A' ? ' · new' : ''}"><b class="ell">${esc(f.file.slice(at))}</b><span class="grow ell">${esc(f.file.slice(0, at).replace(/\/$/, ''))}</span>${f.st === 'A' ? '<em>new</em>' : f.st === 'D' ? '<em>deleted</em>' : ''}${nums(f)}</button>` }
  return `<div class="chg-h" title="What changed in the folder while this round ran">${ICON.files}<span class="grow">${n} file${n === 1 ? '' : 's'} changed</span>${n === e.files.length ? nums({ add: sum('add'), del: sum('del') }) : ''}<button data-made-all>All changes</button></div>${e.files.map(row).join('')}${cut ? `<button class="chg-m" data-made-more>${n - MADE} more</button>` : ''}`
}
// Only the latest answer keeps its buttons in sight
function markLast() {
  const box = $('#tl')
  box.querySelectorAll('.step.a.last').forEach(n => n.classList.remove('last'))
  const last = [...box.querySelectorAll('.step.a > .acts1')].pop()
  if (last) last.parentElement.classList.add('last')
}

// A page of the conversation is put together off the screen and then shown at once
function addPage(p) {
  const real = tl, box = document.createElement('div')
  tl = box
  try {
    p.entries.forEach(e => addEntry(e, false))
    const open = () => [...box.querySelectorAll('.tool.wait')]
    for (const n of open()) { const e = lost.get(n.dataset.tid); if (e) { lost.delete(n.dataset.tid); addEntry(e, false) } }          // it came back on the page after this one
    if (A.status !== 'running' || real.querySelector('.runline')) for (const n of open()) if (n.matches('.help')) helpDone(n, { bad: 'stopped' }); else toolDone(n)
  } finally { tl = real }
  sent.unshift(...p.entries.filter(e => e.role === 'user' && !WHY[e.why] && e.text).map(e => e.text.split(ATT_MARK)[0]))
  tl.prepend(...box.childNodes)
  older = p.from
  const b = $('#older')
  if (b) b.remove()
  if (older) { const more = el('', '<button class="btn sm ghost">Earlier messages</button>'); more.id = 'older'; tl.prepend(more) }
  markLast(); drawMarks()
}
async function loadOlder() {
  if (olderBusy || !older) return
  olderBusy = true
  const p = await hive.call('log', ID, older)
  if (p && p.entries) { const h = pane.scrollHeight; addPage(p); pane.scrollTop += pane.scrollHeight - h }      // what was being read stays where it is
  olderBusy = false
}
pane.addEventListener('scroll', () => { if (older && pane.scrollTop < 600) loadOlder() }, { passive: true })
pane.addEventListener('click', e => { if (e.target.closest('#older')) loadOlder() })

// Once a round is over, its steps fold into one line; the answer, errors and pictures stay in sight. Gives the answer back
function foldWork(e) {
  const round = []
  for (let n = tl.lastElementChild; n && !n.matches('.step.user, .runline, .work'); n = n.previousElementSibling) round.unshift(n)
  const answer = round.filter(n => n.matches('.step.a:not(.sub)')).pop()
  const steps = round.slice(0, answer ? round.indexOf(answer) : 0).filter(n => n.matches('.runs, .step.a, .logblk, .sys:not(.q-asked)') && !n.querySelector('.gallery, .lnk, [class^=gate]'))
  if (steps.some(n => n.querySelector('.tool:not(.think)'))) {
    const d = document.createElement('details')
    d.className = 'work'
    d.innerHTML = `<summary>${combOf(['command'])}<span class="ell">Worked for ${fmtDur(e.ms || 0)}<span class="mind1">${workText(steps)}</span></span>${ICON.caretR}</summary><div class="in1"></div>`
    steps[0].before(d); d.lastElementChild.append(...steps)
  }
  return answer
}

// While a round is on: how long, under everything else. It goes in the same moment as the answer is done, not when the news of it arrives: the page would jump twice
let overAt = 0
function updWorking() {
  const on = A.status === 'running' && A.runStart !== overAt
  let w = $('#working')
  if (on && !w) { const stick = nearBottom(); w = el('', '<span class="wee"></span><span class="wt sweep"></span>'); w.id = 'working'; w._stick = stick; $('#tl').after(w) }
  if (!on) return void (w && w.remove())
  const you = chatWaits(A), t = you ? 'Waiting for you' : `${thinking ? 'Thinking' : 'Working'}${A.runStart ? ` · ${fmtDur(Date.now() - A.runStart)}` : '…'}`, x = w.lastElementChild, who = [SKIN, A.face, A.color, A.plain && A.engine].join()
  if (w._who !== who) { w._who = who; w.firstElementChild.innerHTML = A.plain ? beeFace(A, 20) : beeSvg(A, 'happy', 22) }
  helpTick()
  if (x.textContent !== t) x.textContent = t
  if (w._stick) { w._stick = false; toBottom() }
  x.classList.toggle('sweep', !you && !liveNode && ![...tl.querySelectorAll('.tool.wait:not(.help)')].some(n => !n.closest('.help')))          // one light at a time
}

// ───────── Marks and the way down ─────────
const MARKS = 20
function drawMarks() {
  const us = [...$('#tl').querySelectorAll('.step.user')].slice(-MARKS), box = $('#marks')
  box._us = us
  box.innerHTML = us.length > 1 ? us.map((_, i) => `<button data-i="${i}" tabindex="-1"><i></i></button>`).join('') : ''
  seeMarks()
}
let seeing = 0
function seeMarks() {
  if (seeing) return
  seeing = requestAnimationFrame(() => {
    seeing = 0
    $('#down').hidden = tab !== 'chat' || pane.scrollHeight - pane.scrollTop - pane.clientHeight < 160
    const box = $('#marks'), us = box._us || []
    if (us.length < 2) return
    const mid = pane.scrollTop + pane.clientHeight / 2
    let at = 0; us.forEach((n, i) => { if (n.offsetTop <= mid) at = i })
    ;[...box.children].forEach((b, i) => b.classList.toggle('on', i === at))
  })
}
pane.addEventListener('scroll', seeMarks, { passive: true })
const jumpTo = n => pane.scrollTo({ top: Math.max(0, n.offsetTop - 24), behavior: 'smooth' })
const markOf = e => { const b = e.target.closest('[data-i]'); return b && ($('#marks')._us || [])[+b.dataset.i] }
$('#marks').addEventListener('click', e => { const n = markOf(e); if (n) jumpTo(n) })
$('#marks').addEventListener('mouseover', e => {
  const n = markOf(e), old = $('#mark-tip'); if (old) old.remove()
  if (!n) return
  const tip = el('', esc(String(n._text || '').slice(0, 300))), r = e.target.closest('[data-i]').getBoundingClientRect(), c = $('#col').getBoundingClientRect()
  tip.id = 'mark-tip'; tip.style.top = r.top - c.top + 5 + 'px'; $('#col').appendChild(tip)
})
$('#marks').addEventListener('mouseleave', () => { const t = $('#mark-tip'); if (t) t.remove() })
$('#down').innerHTML = ICON.down
$('#down').addEventListener('click', () => pane.scrollTo({ top: pane.scrollHeight, behavior: 'smooth' }))
pane.addEventListener('click', e => { const b = e.target.closest('.runs > .sum'); if (b) b.parentElement.classList.toggle('open') })

// ───────── Header ─────────
function renderHead() {
  document.title = `${A.name} · ${A.bee ? A.title || 'Chat' : A.task}`
  const key = [A.color, A.face, A.status, rankOf(A.xp).i, A.plain && A.engine].join()
  if ($('#h-bee')._k !== key) { $('#h-bee')._k = key; $('#h-bee').innerHTML = beeOf(A, 26) }
  if ($('#h-rank')) $('#h-rank').innerHTML = rankChip(A)
  $('#h-name').textContent = A.name
  $('#h-task').textContent = A.bee ? (EMBED ? '' : '· ') + (A.title || 'New chat') : EMBED ? '' : '· ' + A.task;
  const sp = A.space && (S.spaces || []).find(x => x.id === A.space), br = sp ? sp.branch : A.isolate ? A.branch : A.git && A.git.branch, where = `${ICON.folder}<span class="ell">${esc(tilde(A.workspace, S.home))}</span>${br ? ICON.branch + `<span class="ell">${esc(br)}</span>` : ''}`
  if ($('#where')._h !== where) { $('#where')._h = where; $('#where').innerHTML = where }
  $('#where').hidden = !!A.staff          // who looks after the hive works in no folder
  if (A.staff) input.placeholder = COURT[A.staff].hint
  $('#h-task').title = 'Browse files'
  $('#h-n').textContent = A.changes && A.changes.files ? A.changes.files : ''
  $('#h-pill').innerHTML = pill(A.status)
  const b = (a, icon, title, on) => `<button class="ib${on ? ' on' : ''}" data-h="${a}" title="${title}">${ICON[icon]}</button>`
  const html = (canGoOn() ? `<button class="say" data-h="continue">${ICON.play}${A.needsSetup ? 'Retry clone' : 'Resume'}</button>` : '')
    + (EMBED ? b('split', 'split', 'Another chat beside this one') : b('term', 'terminal', 'Terminal (⌃`)', !$('#term').hidden) + b('side', 'sidebar', 'Files sidebar (⌘B)', !$('#tree').hidden)) + b('more', 'more', 'More')
  if ($('#h-btns')._h !== html) { $('#h-btns')._h = html; $('#h-btns').innerHTML = html }
}
const canGoOn = () => A.status === 'paused' || (A.needsSetup && A.status !== 'setup') || (['stopped', 'error', 'sleeping'].includes(A.status) && !!A.lastRunAt)
function moreMenu(x, y) {
  const n = A.changes && A.changes.files, go = (label, icon, t, key) => ({ label, icon: ICON[icon], key, run: () => setTab(t) })
  popMenu(x, y, [
    go(`Changes${n ? ` (${n})` : ''}`, 'branch', 'changes', EMBED ? '' : '⌘2'), go('Files', 'files', 'files', EMBED ? '' : '⌘3'), go('Media', 'image', 'media', EMBED ? '' : '⌘4'), { label: 'Terminal', icon: ICON.terminal, key: '⌃`', run: () => toggleTerm() }, null,
    { label: 'Continue in another chat', icon: ICON.fork, run: () => forkAt(0) }, ...(EMBED ? [{ label: 'Open in its own window', icon: ICON.window, run: () => hive.call('openWindow', A.id) }] : []), { label: 'Show the folder in Finder', icon: ICON.finder, run: () => call('reveal', ID) }, null,
    { label: 'Copy the chat as Markdown', icon: ICON.copy, run: async () => { if (await call('chatText', ID, 'copy')) toast('Copied') } }, { label: 'Save the chat as a file…', icon: ICON.down, run: async () => { const r = await call('chatText', ID); if (r && !r.no) toast('Saved') } }, null,
     ...(A.plain || (find1(beeId1()) || {}).staff ? [] : [{ label: 'Bee settings', icon: ICON.gear, run: () => hive.call('editBee', beeId1()) }]),
    ...(A.status === 'running' ? [null, { label: 'Pause', icon: ICON.pause, run: () => act('pause') }] : []), ...(['running', 'paused', 'setup'].includes(A.status) ? [...(A.status === 'running' ? [] : [null]), { label: 'Stop', icon: ICON.stop, danger: true, run: () => act('stop') }] : []),
  ])
}
$('#h-btns').addEventListener('click', e => {
  const h = (e.target.closest('[data-h]') || {}).dataset
  if (!h) return
  if (h.h === 'side') setSide($('#tree').hidden)
  else if (h.h === 'term') toggleTerm()
  else if (h.h === 'split') parent.postMessage({ hive: 'split' }, '*')
  else if (h.h === 'more') { const r = e.target.closest('[data-h]').getBoundingClientRect(); moreMenu(r.right - 210, r.bottom + 6) }
  else act(h.h)
})
// quiet: a file picked in the main window's panel, which has the tree already
function setTab(t, quiet) {
  tab = t
  document.documentElement.classList.toggle('on-chat', t === 'chat'); seeMarks(); $('#marks').hidden = t !== 'chat'
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t))
  for (const k of ['chat', 'changes', 'files', 'media']) $('#pane-' + k).hidden = t !== k
  if (t !== 'media') stopMedia()
  if (t === 'changes') loadChanges()
  else if (t === 'media') loadMedia()
  else if (t === 'files') { if (!EMBED || (!F.cur && !quiet)) setSide(true) }
  else $('#input').focus()
  tellFile()
}
for (const x of ['#h-task', '#where']) $(x).addEventListener('click', () => setSide(true))
$('.tabs .to-chat').innerHTML = ICON.left + 'Chat'
document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab) })

// ───────── Changes ─────────
let diffAt = new URLSearchParams(location.search).get('diff') || ''          // the file to show first
let scope = ''                                            // '' what is not committed, 'all' since the base, or one commit; set by the panel
function setScope(x) { if (scope !== x) { scope = x; changesData = null } }
async function loadChanges(quiet) {
  if (tab !== 'changes' || changesLoading) return
  changesLoading = true
  if (!changesData && !quiet) $('#changes').innerHTML = '<div class="note">Reading changes…</div>'
  const r = await call('changes', ID, scope)
  changesLoading = false
  if (r) { changesData = r; if (!$('.dform')) renderChanges(); loadPr() }      // a note being written is left alone
}
function renderChanges() {
  const c = changesData, box = $('#changes')
  if (!c.repo) { box.innerHTML = `<div class="note">Not a git repo<br><br><button class="btn sm" data-c="term">${ICON.terminal}Open in Terminal</button></div>`; return }
  const chunks = {}
  for (const part of c.diff.split(/^(?=diff --git )/m)) { const mm = part.match(/^diff --git a\/.* b\/(.*)$/m); if (mm) chunks[mm[1]] = part }
  const n = c.files.length, running = A.status === 'running' || A.status === 'paused', msg = $('#c-msg') ? $('#c-msg').value : ''
  const open = new Set([...box.querySelectorAll('details[open]')].map(d => d.dataset.f)), had = box.querySelector('details')
  const notesBar = () => `<div class="nbar">${NOTES.length} note${NOTES.length === 1 ? '' : 's'} on this diff<span class="grow"></span><button class="btn sm primary" data-n="send">Send${A.plain ? '' : ` to ${esc(A.name)}`}</button></div>`
  const fileDiffs = () => c.files.map(f => `<details class="file" data-f="${esc(f.file)}" ${(had ? open.has(f.file) : n <= 6) ? 'open' : ''}><summary>${ICON.caretR}<span class="grow ell">${esc(f.was ? `${f.was} → ${f.file}` : f.file)}</span>${f.binary ? '<span class="faint">binary</span>' : `<span class="add">+${f.add}</span><span class="del">−${f.del}</span>`}</summary><div class="diff">${diffHtml(chunks[f.file] || '')}</div></details>`).join('')
  const of = c.scope === 'all' ? `All changes since ${c.base}` : c.scope ? ((c.log || []).find(x => x.id === c.scope) || {}).subject || c.scope.slice(0, 7) : ''
  box.innerHTML = of ? `<div class="cbar"><div class="br grow ell">${c.scope === 'all' ? ICON.branch : ICON.commit}${esc(of)}<span>· ${n} file${n === 1 ? '' : 's'}</span></div><button class="btn sm" data-c="open">Only what is not committed</button></div><div id="prbar" hidden></div>${NOTES.length ? notesBar() : ''}${fileDiffs()}` : `
  <div class="cbar"><div class="br grow ell">${ICON.branch}${esc(c.branch || '(no commits yet)')}${c.isolated ? `<span>· ${c.toMerge} ahead of ${esc(c.mainBranch)}</span>` : ''}</div>
    <button class="btn sm ghost" data-c="refresh">${ICON.refresh}Refresh</button><button class="btn sm ghost" data-c="term">${ICON.terminal}Terminal</button>
    ${c.isolated ? `<button class="btn sm" data-c="merge" ${c.toMerge > 0 && !n && !running ? '' : 'disabled'} title="${n ? 'Commit first' : c.toMerge ? '' : 'No new commits on the branch'}">${ICON.merge}Merge into ${esc(c.mainBranch)}</button>` : ''}
    ${c.origin ? `<button class="btn sm" data-c="pr" ${n ? 'disabled title="Commit first"' : ''}>${ICON.pr}Open PR</button>` : ''}
    ${n ? `<button class="btn sm danger" data-c="discard">Discard</button>` : ''}</div>
  <div id="prbar" hidden></div>
  ${NOTES.length ? notesBar() : ''}
  ${n ? `<div class="commit"><textarea id="c-msg" rows="1" placeholder="Commit message" spellcheck="false">${esc(msg)}</textarea><button class="btn icon" data-c="write" title="Write the message from the changes">${ICON.spark}</button><button class="btn primary" data-c="commit" ${running ? 'disabled title="Wait for this round to finish"' : ''}>Commit ${n} file${n === 1 ? '' : 's'}</button></div>` : ''}
  ${n ? fileDiffs() : `<div class="note">No changes${c.isolated && c.toMerge ? `<br>${c.toMerge} commit${c.toMerge === 1 ? '' : 's'} not merged into ${esc(c.mainBranch)} yet` : ''}</div>`}`
  renderPr(); growMsg()
  if (diffAt) { const d = [...box.querySelectorAll('details.file')].find(x => x.dataset.f === diffAt); diffAt = ''; if (d) { d.open = true; d.scrollIntoView({ block: 'start' }) } }
}
$('#changes').addEventListener('click', async e => {
  const b = e.target.closest('[data-c]')
  if (!b || b.disabled) return
  const k = b.dataset.c, again = async ok => { if (ok) { changesData = null; await loadChanges() } }
  if (k === 'refresh') return loadChanges()
  if (k === 'open') { setScope(''); return loadChanges() }
  if (k === 'term') return call('terminal', ID)
  if (k === 'commit') { const m = $('#c-msg').value.trim(); if (!m) return $('#c-msg').focus(); b.disabled = true; const ok = await call('commit', ID, m); if (ok) { $('#c-msg').value = ''; toast('Committed') } return again(true) }
  if (k === 'discard') { if (confirm('Discard all uncommitted changes? This cannot be undone.')) again(await call('discard', ID)); return }
  if (k === 'merge') { b.disabled = true; const ok = await call('mergeBack', ID); if (ok) toast(`Merged into ${changesData.mainBranch}`); return again(true) }
  if (k === 'pr') return again(await newPr())
  if (k === 'write') return writeCommit(b)
})
$('#changes').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'c-msg' && !e.isComposing && !e.shiftKey) { e.preventDefault(); $('[data-c="commit"]').click() } })
$('#changes').addEventListener('input', e => { if (e.target.id === 'c-msg') growMsg() })

// ───────── Files ─────────
// input: a name being typed in the tree ({kind: file | folder | rename, dir, from}); mode: tree | search
const F = { kids: new Map(), open: new Set(), sel: '', selDir: false, line: 0, ready: false, cur: null, input: null, mode: 'tree', q: '', found: null, read: saved('md-read', 'yes') !== 'no' }
const parentOf = p => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '')
const baseOf = p => p.slice(p.lastIndexOf('/') + 1)
const fmtSize = n => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB' : (n / 1048576).toFixed(1) + ' MB')
const ed = () => $('#ed'), vbody = () => $('#view.read .vmd') || $('#view .ved') || $('#view .vbody')
const dirty = () => !!(F.cur && F.cur.kind === 'text' && ed() && ed().value !== F.cur.text)
async function loadDir(rel, quiet) {
  const r = quiet ? await hive.call('ls', ID, rel) : await call('ls', ID, rel)
  if (r && r.items) F.kids.set(rel, r)
  else { F.kids.delete(rel); F.open.delete(rel) }
  return !!(r && r.items)
}
const padOf = depth => `style="padding-left:${6 + depth * 14}px"`
const nameInput = depth => `<div class="tn edit" ${padOf(depth)}><span class="tw"></span>${F.input.kind === 'folder' ? ICON.folder : ''}<input type="text" id="t-name" spellcheck="false" autocomplete="off" value="${esc(F.input.kind === 'rename' ? baseOf(F.input.from) : '')}" placeholder="${F.input.kind === 'folder' ? 'Folder name' : F.input.kind === 'file' ? 'File name' : ''}"></div>`
function treeHtml(rel, depth) {
  const k = F.kids.get(rel)
  if (!k) return ''
  const pad = padOf(depth), inp = F.input
  return (inp && inp.kind !== 'rename' && inp.dir === rel ? nameInput(depth) : '') + k.items.map(it => {
    const p = rel ? rel + '/' + it.name : it.name, open = it.dir && F.open.has(p)
    if (inp && inp.kind === 'rename' && inp.from === p) return nameInput(depth) + (open ? treeHtml(p, depth + 1) : '')
    return `<div class="tn${p === F.sel ? ' on' : ''}" data-p="${esc(p)}"${it.dir ? ' data-d="1"' : ''} ${pad} title="${esc(p)}"><span class="tw">${it.dir ? (open ? '▾' : '▸') : ''}</span>${it.dir ? ICON.folder : ''}<span class="ell">${esc(it.name)}</span></div>${open ? treeHtml(p, depth + 1) : ''}`
  }).join('') + (k.more ? `<div class="tn more" ${pad}><span class="tw"></span>${k.more} more not shown</div>` : '')
}
const tbtn = (t, icon, title, on) => `<button class="btn sm icon ghost${on ? ' on' : ''}" data-t="${t}" title="${title}">${icon}</button>`
function renderTree() {
  const k = F.kids.get(''), head = `<div class="thead"><span class="grow ell">${esc(A.task)}</span>${tbtn('file', ICON.newFile, 'New file')}${tbtn('folder', ICON.newFolder, 'New folder')}${tbtn('search', ICON.search, 'Search in files ⇧⌘F', F.mode === 'search')}${tbtn('refresh', ICON.refresh, 'Refresh')}</div>`
  if (F.mode === 'search') {
    const keep = $('#t-q') ? [$('#t-q').selectionStart, $('#t-q').selectionEnd] : null
    $('#tree').innerHTML = head + `<div class="tsearch"><input type="text" id="t-q" spellcheck="false" autocomplete="off" placeholder="File name or text" value="${esc(F.q)}"></div><div id="t-found">${foundHtml()}</div>`
    if (keep) { $('#t-q').focus(); $('#t-q').setSelectionRange(keep[0], keep[1]) }
    return
  }
  $('#tree').innerHTML = head + (k && !k.items.length && !F.input ? '<div class="tn more"><span class="tw"></span>Empty folder</div>' : treeHtml('', 0))
  const inp = $('#t-name')
  if (inp) { inp.focus(); const dot = inp.value.lastIndexOf('.'); inp.setSelectionRange(0, dot > 0 ? dot : inp.value.length); inp.scrollIntoView({ block: 'nearest' }) }
}
// Search: file names first, then lines that contain the text
const markHit = h => `${esc(h.text.slice(0, h.col))}<b>${esc(h.text.slice(h.col, h.col + F.q.length))}</b>${esc(h.text.slice(h.col + F.q.length))}`
function foundHtml() {
  const f = F.found
  if (!F.q.trim()) return '<div class="tnote">Type to find files by name and lines by text. A capital letter makes it case-sensitive.</div>'
  if (!f) return '<div class="tnote">Searching…</div>'
  if (!f.names.length && !f.hits.length) return '<div class="tnote">Nothing found</div>'
  const groups = new Map()
  for (const h of f.hits) (groups.get(h.rel) || groups.set(h.rel, []).get(h.rel)).push(h)
  return (f.names.length ? '<div class="tsec">Files</div>' + f.names.map(p => `<div class="tn" data-p="${esc(p.replace(/\/$/, ''))}"${p.endsWith('/') ? ' data-d="1"' : ''} title="${esc(p)}">${p.endsWith('/') ? ICON.folder : ''}<span class="ell">${esc(baseOf(p.replace(/\/$/, '')))}</span><span class="tdir ell">${esc(parentOf(p.replace(/\/$/, '')))}</span></div>`).join('') : '')
    + (f.hits.length ? `<div class="tsec">Text${f.more ? ' · first 200 shown' : ` · ${f.hits.length}`}</div>` + [...groups].map(([rel, hs]) => `<div class="tn tfile" data-p="${esc(rel)}" title="${esc(rel)}"><span class="ell">${esc(baseOf(rel))}</span><span class="tdir ell">${esc(parentOf(rel))}</span><span class="tcount">${hs.length}</span></div>`
      + hs.map(h => `<div class="tn thit" data-p="${esc(rel)}" data-line="${h.line}"><span class="tl">${h.line}</span><span class="ell">${markHit(h)}</span></div>`).join('')).join('') : '')
}
let searchSeq = 0, searchTimer = null
function runSearch() {
  clearTimeout(searchTimer)
  const q = F.q, seq = ++searchSeq
  F.found = null
  if ($('#t-found')) $('#t-found').innerHTML = foundHtml()
  if (!q.trim()) return
  searchTimer = setTimeout(async () => {
    const [names, g] = await Promise.all([hive.call('findFiles', ID, q.trim()), hive.call('grepFiles', ID, q)])
    if (seq !== searchSeq) return
    F.found = { names: Array.isArray(names) ? names : [], hits: (g && g.hits) || [], more: !!(g && g.more) }
    if ($('#t-found')) $('#t-found').innerHTML = foundHtml()
  }, 180)
}
function setSearch(on, q) {
  setSide(true)
  F.mode = on ? 'search' : 'tree'; F.input = null
  if (on && typeof q === 'string' && q) { F.q = q; runSearch() }
  renderTree()
  if (on) { $('#t-q').focus(); $('#t-q').select() }
}

// The viewer is an editor for text files inside the folder. Line numbers and the text scroll together
const lineCount = t => t.split('\n').length
function renderView() {
  const v = $('#view'), c = F.cur
  if (!c) { v.innerHTML = '<div class="note">Pick a file to read or edit it</div>'; return }
  const canEdit = c.kind === 'text' && !c.cut && !c.outside, md = canEdit && /\.(md|markdown)$/i.test(c.rel), read = md && F.read && !F.line && !!c.text.trim()
  v.classList.toggle('read', read)
  const bar = `<div class="vbar"><button class="btn sm ghost vback" data-v="back" title="Back to the conversation (Esc)">← Chat</button><span class="vdot" id="v-dot" hidden title="Unsaved changes">●</span><span class="ell" title="${esc(c.abs || c.rel)}">${esc(c.rel)}</span>${c.own ? `<span class="sz ell">${esc(c.sub || '')}</span>` : ''}<span class="grow"></span><span class="sz" id="v-sz">${fmtSize(c.size)}${c.cut ? ' · first 400 KB shown, read-only' : c.kind === 'text' && c.outside ? ' · outside the folder, read-only' : ''}</span>`
    + (md ? `<span class="seg vseg"><button type="button" data-v="read" class="${read ? 'on' : ''}">Read</button><button type="button" data-v="edit" class="${read ? '' : 'on'}">Edit</button></span>` : '') + (c.kind === 'text' && !c.own ? `<button class="btn sm icon ghost" data-v="find" title="Find ⌘F">${ICON.search}</button>` : '') + (canEdit ? `<button class="btn sm" data-v="save" id="v-save" disabled title="Save ⌘S">Save</button>` : '')
    + (c.own && !c.abs ? '' : `<button class="btn sm icon ghost" data-v="reveal" title="Show in Finder">${ICON.finder}</button>`) + '</div>'
  if (c.kind === 'image') v.innerHTML = `${bar}<div class="vbody"><div class="vimg"><img src="${esc(fileUrl(c.abs))}" alt=""></div></div>`
  else if (c.kind === 'binary') v.innerHTML = `${bar}<div class="vbody"><div class="note">Binary file, not shown</div></div>`
  else {
    const n = lineCount(c.text)
    const hl = F.line > 0 && F.line <= n ? `<div class="hl" id="v-hl" style="top:${10 + (F.line - 1) * 19}px"></div>` : ''
    v.innerHTML = `${bar}<div class="vfind" id="v-find" hidden><input type="text" id="f-q" spellcheck="false" autocomplete="off" placeholder="Find"><span id="f-n"></span><button class="btn sm icon ghost" data-v="prev" title="Previous ⇧↩">↑</button><button class="btn sm icon ghost" data-v="next" title="Next ↩">↓</button><button class="btn sm icon ghost" data-v="find-x" title="Close Esc">${ICON.x}</button></div>
      <div class="vbody vmd"><div class="md"></div></div><div class="vbody ved"><div class="code${c.own ? ' prose' : ''}">${hl}<div class="fhl" id="v-fhl" hidden></div><div class="ln" id="v-ln">${Array.from({ length: n }, (_, i) => i + 1).join('\n')}</div><textarea id="ed" spellcheck="false" wrap="${c.own ? 'soft' : 'off'}" autocomplete="off" autocapitalize="off"${c.own ? ` placeholder="${esc(OWN_HINT[c.rel] || '')}"` : ''}${canEdit ? '' : ' readonly'}></textarea></div></div>`
    ed().value = c.own ? unsaved('own:' + beeId1() + c.own, c.text) : c.text
    if (read) drawRead()
    markDirty()
    if (hl) v.querySelector('.ved').scrollTop = Math.max(0, (F.line - 6) * 19)
  }
}
// A Markdown file as it reads, with what was typed since it was opened. The head of a skill is shown as it is written
function drawRead() { $('#view .vmd .md').innerHTML = renderMd(ed().value.replace(/^---\n([^]*?)\n---\n/, (_, h) => '```\n' + h + '\n```\n'), F.cur.abs && !F.cur.own ? parentOf(F.cur.abs) : '', S.home) }
function setRead(on) {
  F.read = on; F.line = 0
  keep('md-read', on ? 'yes' : 'no')
  $('#view').classList.toggle('read', on)
  for (const b of document.querySelectorAll('.vseg button')) b.classList.toggle('on', (b.dataset.v === 'read') === on)
  if (on) { closeFind(); drawRead() } else ed().focus()
}
function markDirty() {
  const d = dirty()
  if (F.cur && F.cur.own) { const k = 'own:' + beeId1() + F.cur.own; d ? keepText(k, ed().value) : dropText(k) }          // kept over a restart
  if ($('#v-dot')) $('#v-dot').hidden = !d
  if ($('#v-save')) $('#v-save').disabled = !d
  const n = lineCount(ed().value), ln = $('#v-ln')
  if (ln && ln.childElementCount === 0 && ln.textContent.split('\n').length !== n) ln.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n')
  if ($('#v-hl')) $('#v-hl').remove()
}
async function saveFile(force) {
  const c = F.cur
  if (!c || !dirty()) return
  const text = ed().value, r = c.own ? await call('ownWrite', ID, c.own, text) && { size: new Blob([text]).size } : await call('writeFile', ID, c.rel, text, { mtime: c.mtime, force: !!force })
  if (!r) return
  if (r.changed) { if (confirm(`${baseOf(c.rel)} was changed on disk since you opened it, probably by the bee.\n\nSave your version over it?`)) return saveFile(true); return }
  if (c.own) unsaved('own:' + beeId1() + c.own, text)     // what is typed from here on is compared with this
  c.text = text; c.size = r.size; c.mtime = r.mtime
  if ($('#v-sz')) $('#v-sz').textContent = fmtSize(c.size)
  markDirty(); toast('Saved')
  if (typeof loadChanges === 'function' && tab === 'changes') loadChanges(true)
  if (EMBED && !c.own) parent.postMessage({ hive: 'saved' }, '*')
}
// Leaving a file with unsaved edits asks first
const leaveOk = () => !dirty() || F.cur.own || confirm(`Discard the unsaved changes to ${baseOf(F.cur.rel)}?`)
async function openFile(rel, line, quiet) {
  const same = F.cur && !F.cur.own && F.cur.rel === rel
  if (!quiet && !same && !leaveOk()) return false
  if (quiet && dirty()) return false                     // a round ended while you were typing: your text stays
  const r = quiet ? await hive.call('readFile', ID, rel) : await call('readFile', ID, rel)
  if (!r || r.error) { if (quiet) { if (F.sel === rel) F.sel = ''; F.cur = null; renderView() } return false }
  if (!quiet && same && dirty()) { F.line = line || 0; return true }      // same file, edits in progress: keep them
  const top = quiet && vbody() ? vbody().scrollTop : 0
  F.sel = rel; F.selDir = false; F.line = line || 0; F.cur = { ...r, rel, outside: /^(\/|~)/.test(rel) }
  renderView(); tellFile()
  if (quiet && vbody()) vbody().scrollTop = top
  return true
}
// One of the files the app keeps for the bee: its role, a memory, the notes of its project, a skill. key: as beeFiles names them
const OWN_HINT = { 'SOUL.md': 'You look after the checkout. You write small pull requests, run the tests first, and ask before touching payments.', 'MEMORY.md': '- One line for each thing worth remembering', 'HIVE.md': '- One line for each thing every bee should know', 'PROJECT.md': 'How the project is built, what to watch out for, what is off limits.' }
async function openOwn(key, quiet) {
  const same = F.cur && F.cur.own === key
  if (quiet && dirty()) return
  if (!quiet && !same && !leaveOk()) return
  const r = quiet ? await hive.call('ownRead', ID, key) : await call('ownRead', ID, key)
  if (!r || r.error) { if (quiet && same) { F.cur = null; renderView(); tellFile() } return }
  if (quiet && same && r.text === F.cur.text) return
  F.sel = ''; F.line = 0; F.cur = { ...r, rel: r.name }
  renderView(); renderTree(); tellFile()
  if (!quiet && !$('#view').classList.contains('read')) { ed().focus(); ed().setSelectionRange(0, 0); vbody().scrollTop = 0 }
}
// The panel beside the chat marks the file that is open
const tellFile = () => { if (EMBED) parent.postMessage({ hive: 'file', rel: tab === 'files' && F.cur && !F.cur.own ? F.cur.rel : '', own: tab === 'files' && F.cur ? F.cur.own || '' : '' }, '*') }
async function openFiles() {
  if (F.ready) return
  F.ready = true
  await loadDir('')
  renderTree()
}
// The folder tree sits to the left of every tab
function setSide(on) {
  $('#tree').hidden = !on
  if (!EMBED) try { localStorage.setItem('hive-side', on ? '1' : '0') } catch {}
  if (on) openFiles()
}
// Jump to a file or folder: open its parents, select it, scroll it into view
async function showPath(rel, dir, line) {
  if (dir) setSide(true)
  else setTab('files', EMBED)
  if (!F.kids.has('')) await loadDir('')
  const chain = []
  for (let p = dir ? rel : parentOf(rel); p; p = parentOf(p)) chain.unshift(p)
  for (const p of chain) { if (!F.kids.has(p) && !(await loadDir(p))) break; F.open.add(p) }
  if (dir) { F.sel = rel; F.selDir = true }
  else await openFile(rel, line)
  renderTree()
  const on = $('#tree .tn.on')
  if (on) on.scrollIntoView({ block: 'nearest' })
}
// After a round: re-read the open folders and the open file
async function refreshFiles() {
  if (!F.ready) return
  await loadDir('', true)
  for (const p of [...F.open].sort()) await loadDir(p, true)
  if (F.cur && F.cur.own) await openOwn(F.cur.own, true)
  else if (F.cur && !F.cur.outside) { const keep = F.sel, kd = F.selDir; await openFile(F.cur.rel, F.line, true); if (F.cur) { F.sel = keep; F.selDir = kd } }
  if (F.input) return
  renderTree()
  if (F.mode === 'search' && F.q.trim()) runSearch()
}

// New file / new folder / rename: a name typed right in the tree
const targetDir = () => (F.sel && !F.sel.startsWith('/') ? (F.selDir ? F.sel : parentOf(F.sel)) : '')
async function startNew(kind, dir = targetDir()) {
  setSide(true); F.mode = 'tree'
  if (dir && !F.kids.has(dir) && !(await loadDir(dir))) dir = ''
  for (let p = dir; p; p = parentOf(p)) { if (!F.kids.has(p)) await loadDir(p); F.open.add(p) }
  F.input = { kind, dir }
  renderTree()
}
function startRename(p) { F.mode = 'tree'; F.input = { kind: 'rename', from: p, dir: parentOf(p) }; renderTree() }
// Paths under a renamed or deleted entry: remap(from, to) rewrites them, to === null drops them
function remap(from, to) {
  const fix = p => (p === from || p.startsWith(from + '/') ? (to === null ? null : to + p.slice(from.length)) : p)
  F.open = new Set([...F.open].map(fix).filter(x => x !== null))
  for (const k of [...F.kids.keys()]) if (fix(k) !== k) F.kids.delete(k)
  if (F.sel) { const s = fix(F.sel); if (s === null) { F.sel = ''; F.selDir = false } else F.sel = s }
  if (F.cur && !F.cur.own) { const c = fix(F.cur.rel); if (c === null) { F.cur = null; renderView() } else if (c !== F.cur.rel) { F.cur.rel = c; F.cur.abs = ''; const bar = $('#view .vbar .ell'); if (bar) { bar.textContent = c; bar.title = c } } }
}
let committing = false
async function commitName(ok) {
  const inp = F.input, el = $('#t-name')
  if (!inp || committing) return
  const name = el ? el.value.trim() : ''
  F.input = null
  if (!ok || !name || (inp.kind === 'rename' && name === baseOf(inp.from))) return renderTree()
  committing = true
  try {
    const to = (inp.dir ? inp.dir + '/' : '') + name
    if (inp.kind === 'rename') {
      const r = await call('renamePath', ID, inp.from, to)
      if (r) remap(inp.from, r.rel)
    } else {
      const r = await call('newPath', ID, to, inp.kind === 'folder')
      if (r) {
        for (let p = parentOf(r.rel); p; p = parentOf(p)) F.open.add(p)       // "a/b/c.txt" typed as a name is refused by the backend; this covers the folder it went into
        if (r.dir) { F.sel = r.rel; F.selDir = true; F.open.add(r.rel) }
        else { await refreshFiles(); setTab('files'); await openFile(r.rel); renderTree(); if (ed()) ed().focus(); return }
      }
    }
    await refreshFiles()
  } finally { committing = false; renderTree() }
}
async function trashPath(p, isDir) {
  if (!confirm(`Move ${baseOf(p)}${isDir ? ' and everything in it' : ''} to the Trash?`)) return
  if (F.cur && !F.cur.own && (F.cur.rel === p || F.cur.rel.startsWith(p + '/')) && dirty() && !confirm(`${baseOf(F.cur.rel)} has unsaved changes. Delete anyway?`)) return
  if (!(await call('trashPath', ID, p))) return
  remap(p, null)
  await refreshFiles()
}
async function copyPath(p, abs) {
  let text = p
  if (abs) { const l = await hive.call('locate', ID, [p]); text = (Array.isArray(l) && l[0] && l[0].abs) || p }
  try { await navigator.clipboard.writeText(text); toast('Copied') } catch { toast('Could not copy', 'err') }
}

// Right-click menu
function popMenu(x, y, items) {
  closeMenu()
  const m = document.createElement('div')
  m.id = 'ctx'
  m.innerHTML = items.map((it, i) => (it ? `<button data-i="${i}"${it.danger ? ' class="danger"' : ''}>${it.icon || ''}${esc(it.label)}${it.key ? `<span>${esc(it.key)}</span>` : ''}</button>` : '<hr>')).join('')
  document.body.appendChild(m)
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = Math.min(y, innerHeight - m.offsetHeight - 8) + 'px'
  m.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b) return; closeMenu(); items[+b.dataset.i].run() })
}
function closeMenu() { const m = $('#ctx'); if (m) m.remove() }
document.addEventListener('mousedown', e => { if (!e.target.closest('#ctx')) closeMenu() })
window.addEventListener('blur', closeMenu)
$('#tree').addEventListener('contextmenu', e => {
  if (e.target.closest('input')) return
  e.preventDefault()
  const n = e.target.closest('.tn[data-p]'), p = n ? n.dataset.p : '', isDir = !n || !!n.dataset.d, dir = n ? (isDir ? p : parentOf(p)) : ''
  if (n && F.mode === 'tree') { F.sel = p; F.selDir = isDir; renderTree() }
  popMenu(e.clientX, e.clientY, [
    { label: 'New file', run: () => startNew('file', dir) }, { label: 'New folder', run: () => startNew('folder', dir) },
    ...(n ? [null, { label: 'Rename', run: () => startRename(p) }, { label: 'Move to Trash', key: '⌘⌫', danger: true, run: () => trashPath(p, isDir) }] : []),
    null, { label: 'Search in files', key: '⇧⌘F', run: () => setSearch(true) },
    { label: 'Copy path', run: () => copyPath(p, true) }, ...(n ? [{ label: 'Copy relative path', run: () => copyPath(p) }] : []),
    { label: 'Show in Finder', run: () => (n ? call('revealPath', ID, p) : call('reveal', ID)) },
  ])
})
$('#tree').addEventListener('click', async e => {
  if (e.target.closest('input')) return
  const t = e.target.closest('[data-t]')
  if (t) { const k = t.dataset.t; return k === 'file' || k === 'folder' ? startNew(k) : k === 'search' ? setSearch(F.mode !== 'search') : refreshFiles() }
  const n = e.target.closest('.tn[data-p]')
  if (!n) return
  const p = n.dataset.p
  if (e.metaKey) return call('revealPath', ID, p)
  if (F.mode === 'search') return n.dataset.d ? (F.mode = 'tree', showPath(p, true)) : (setTab('files'), void openFile(p, +n.dataset.line || 0))
  if (!n.dataset.d) { setTab('files'); await openFile(p); return renderTree() }
  F.sel = p; F.selDir = true
  if (F.open.has(p)) F.open.delete(p)
  else if (F.kids.has(p) || await loadDir(p)) F.open.add(p)
  renderTree()
})
$('#tree').addEventListener('keydown', e => {
  if (e.target.id === 't-name') { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); commitName(true) } else if (e.key === 'Escape') { e.preventDefault(); commitName(false) } }
  if (e.target.id === 't-q' && e.key === 'Escape') { e.preventDefault(); setSearch(false) }
})
$('#tree').addEventListener('focusout', e => { if (e.target.id === 't-name') setTimeout(() => { if (F.input && document.activeElement !== $('#t-name')) commitName(true) }, 0) })
$('#tree').addEventListener('input', e => { if (e.target.id === 't-q') { F.q = e.target.value; runSearch() } })

// Find in the open file: the match is drawn over the text, and the caret is placed on it
const FIND = { hits: [], at: -1 }
let meter = null
function textWidth(s) {
  if (!meter) { meter = document.createElement('canvas').getContext('2d'); meter.font = getComputedStyle(ed()).font }
  let out = ''
  for (const ch of s) out += ch === '\t' ? ' '.repeat(2 - (out.length % 2)) : ch
  return meter.measureText(out).width
}
function findAll() {
  const q = $('#f-q').value, text = ed().value, strict = /[A-Z]/.test(q), hay = strict ? text : text.toLowerCase(), needle = strict ? q : q.toLowerCase()
  FIND.hits = []
  if (needle) for (let i = hay.indexOf(needle); i >= 0 && FIND.hits.length < 5000; i = hay.indexOf(needle, i + needle.length)) FIND.hits.push(i)
  return needle.length
}
function showHit(step, keepFocus) {
  const len = findAll(), box = $('#v-fhl'), n = FIND.hits.length
  if (!n) { FIND.at = -1; box.hidden = true; $('#f-n').textContent = $('#f-q').value ? 'No results' : ''; return }
  if (step === 0) { const caret = ed().selectionStart; FIND.at = Math.max(0, FIND.hits.findIndex(i => i >= caret)) }
  else FIND.at = ((FIND.at < 0 ? 0 : FIND.at + step) % n + n) % n
  const i = FIND.hits[FIND.at], text = ed().value, start = text.lastIndexOf('\n', i - 1) + 1, row = text.slice(0, i).split('\n').length - 1
  const left = $('#v-ln').offsetWidth + textWidth(text.slice(start, i)), width = Math.max(4, textWidth(text.slice(start, i + len)) - textWidth(text.slice(start, i)))
  box.hidden = false; box.style.cssText = `top:${10 + row * 19}px;left:${left}px;width:${width}px`
  $('#f-n').textContent = `${FIND.at + 1} of ${n}${n >= 5000 ? '+' : ''}`
  const body = $('#view .ved')
  if (10 + row * 19 < body.scrollTop + 30 || 10 + row * 19 > body.scrollTop + body.clientHeight - 50) body.scrollTop = Math.max(0, row * 19 - body.clientHeight / 3)
  if (left < body.scrollLeft + 60 || left + width > body.scrollLeft + body.clientWidth - 20) body.scrollLeft = Math.max(0, left - body.clientWidth / 2)
  ed().setSelectionRange(i, i + len)
  if (!keepFocus) $('#f-q').focus()
}
function openFind() {
  if (!F.cur || F.cur.kind !== 'text' || F.cur.own || !ed()) return          // what the app keeps is prose with long lines, where a hit has no fixed place
  if ($('#view').classList.contains('read')) setRead(false)
  const sel = ed().value.slice(ed().selectionStart, ed().selectionEnd)
  $('#v-find').hidden = false
  if (sel && !sel.includes('\n') && sel.length < 200) $('#f-q').value = sel
  $('#f-q').focus(); $('#f-q').select()
  showHit(0)
}
function closeFind() { if ($('#v-find')) { $('#v-find').hidden = true; $('#v-fhl').hidden = true; ed().focus() } }
$('#view').addEventListener('click', e => {
  const b = e.target.closest('[data-v]')
  if (!b || !F.cur) return
  const k = b.dataset.v
  if (k === 'back') setTab('chat')
  else if (k === 'reveal') F.cur.own ? call('ownReveal', ID, F.cur.own) : call('revealPath', ID, F.cur.rel)
  else if (k === 'read' || k === 'edit') setRead(k === 'read')
  else if (k === 'save') saveFile()
  else if (k === 'find') ($('#v-find').hidden ? openFind() : closeFind())
  else if (k === 'next') showHit(1)
  else if (k === 'prev') showHit(-1)
  else if (k === 'find-x') closeFind()
})
$('#view').addEventListener('input', e => {
  if (e.target.id === 'ed') { markDirty(); if ($('#v-find') && !$('#v-find').hidden) $('#v-fhl').hidden = true }
  if (e.target.id === 'f-q') showHit(0)
})
$('#view').addEventListener('keydown', e => {
  if (e.target.id === 'f-q') {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); showHit(e.shiftKey ? -1 : 1) }
    else if (e.key === 'Escape') { e.preventDefault(); closeFind() }
  }
  if (e.target.id === 'ed') {
    if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.readOnly) { e.preventDefault(); document.execCommand('insertText', false, '  ') }
    else if (e.key === 'Escape' && $('#v-find') && !$('#v-find').hidden) closeFind()
  }
})

// ───────── Approvals ─────────
function renderApprovals() {
  const list = A.approvals || [], key = list.map(x => x.id).join()
  const box = $('#approvals')
  if (box._k === key) return
  box._k = key
  box.innerHTML = list.map(r => `<div class="approval"><div class="ttl">${ICON.shield}<div>${esc(A.plain ? engOf(A.engine).label : A.name)} wants to use ${esc(r.tool)}${r.desc ? ` <span>· ${esc(r.desc)}</span>` : ''}</div></div><pre>${esc(r.input)}</pre>
    <div class="acts"><button class="btn primary" data-ap="${r.id}" data-ok="1">Allow</button>${r.once ? '' : `<button class="btn" data-ap="${r.id}" data-ok="1" data-always="1">Always allow ${esc(r.tool)}</button>`}<button class="btn danger" data-ap="${r.id}">Deny</button></div></div>`).join('')
  const first = box.querySelector('.btn.primary')
  if (first) first.focus()
}
$('#approvals').addEventListener('click', e => { const b = e.target.closest('[data-ap]'); if (b) call('decide', ID, b.dataset.ap, !!b.dataset.ok, !!b.dataset.always) })

// ───────── Composer ─────────
const input = $('#input')
const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(260, input.scrollHeight) + 'px' }
function renderAtts() { keepDraft(); $('#atts').innerHTML = atts.map((a, i) => `<span class="att" title="${esc(a.path)}">${IMG_EXT.test(a.path) ? `<img src="${esc(fileUrl(a.path))}" alt="">` : `<span class="doc">${esc(a.name)}</span>`}<button data-rm="${i}" title="Remove">${ICON.x}</button></span>`).join(''); updSend() }
$('#atts').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { atts.splice(+b.dataset.rm, 1); renderAtts() } })
const b64 = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s) }
async function addFiles(files) {
  for (const f of files) {
    if (f.size > 50 * 1024 * 1024) { toast(`${f.name} is over 50MB, not added`, 'err'); continue }
    const r = await call('attach', ID, f.name || 'pasted.png', b64(await f.arrayBuffer()))
    if (r) atts.push(r)
  }
  renderAtts()
}
async function pickFiles() {
  const paths = await call('pickFiles', ID)
  for (const p of Array.isArray(paths) ? paths : []) { const r = await call('attachPath', ID, p); if (r) atts.push(r) }
  renderAtts(); input.focus()
}
input.addEventListener('paste', e => {
  const d = e.clipboardData, fs = [...(d ? d.files : [])], text = d ? d.getData('text/plain') : ''
  if (fs.length) { e.preventDefault(); return addFiles(fs) }
  if (text.length > 6000 || text.split('\n').length > 100) { e.preventDefault(); addFiles([new File([text], 'pasted.txt', { type: 'text/plain' })]); toast('Long text: attached as a file') }      // a wall of text would push the message out of sight
})
const comp = $('#composer')
window.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); comp.classList.add('drop') } })
window.addEventListener('dragleave', e => { if (!e.relatedTarget) comp.classList.remove('drop') })
window.addEventListener('drop', e => { e.preventDefault(); comp.classList.remove('drop'); const fs = [...(e.dataTransfer ? e.dataTransfer.files : [])]; if (fs.length) addFiles(fs) })
$('#attach').innerHTML = ICON.plus
$('#attach').addEventListener('click', pickFiles)
comp.addEventListener('mousedown', e => { if (e.target === comp || e.target.matches('.cbtns, .cbtns > .grow')) { e.preventDefault(); input.focus() } })

const onRound = () => A.status === 'running' || A.status === 'paused'
// It asked something or gave the user its browser: what they write is the answer, and goes to it at once
const hears = () => A.status === 'running' && (!!A.hand || (A.asks || []).some(q => !q.later))
function updSend() {
  const empty = !input.value.trim() && !atts.length, busy = onRound()
  const s = $('#send'), stop = empty && busy
  s.className = stop ? 'stop' : ''
  s.title = stop ? 'Stop' : busy && !hears() ? `Queue it for after this round (${keysFor().now} sends it now)` : `Send (${keysFor().send})`
  s.disabled = empty && !busy || A.status === 'setup'
  const html = stop ? ICON.stop : ICON.send
  if (s._h !== html) { s._h = html; s.innerHTML = html }
}
const keysFor = () => (S.settings.enterLine ? { send: '⌘↩', now: '⇧⌘↩' } : { send: '↩', now: '⌘↩' })
async function send(now) {
  const text = input.value.trim()
  if (!text && !atts.length) { const q = now && onRound() && (A.queue || []).find(x => x.mine); if (q) qDo('now', q.id); return }
  if (A.status === 'setup') return toast('Still setting up the repo')
  if (text.startsWith('/') && !text.includes('\n') && runSlash(text)) return
  if (isBang(text)) return runBang(text.slice(1).trim())
  const full = (text || 'Take a look at these attachments.') + (atts.length ? ATT_MARK + atts.map(a => '- ' + a.path).join('\n') : '')
  input.value = ''; atts = []; renderAtts(); grow(); hideSlash(); men = null; histAt = -1; keepDraft()
  await act('run', full, { relay: !!(A.chatRelay && isLead()), now: !!now })
}
$('#send').addEventListener('click', () => { if ($('#send').classList.contains('stop')) act('stop'); else send() })

// "! npm test": a command of the user's own, run in the folder of this chat. The bee reads what came out with the next message
const isBang = text => /^![ \t]*[^\s!]/.test(text) && !text.includes('\n') && !atts.length
async function runBang(cmd) {
  input.value = ''; grow(); hideSlash(); men = null; histAt = -1; keepDraft(); updSend()
  const n = shellNode({ text: cmd, wait: true })
  $('#empty') && $('#empty').remove()
  tl.appendChild(n); toBottom()
  const r = await hive.call('bang', ID, cmd)
  n.remove()
  if (r && r.error) { toast(r.error, 'err'); if (!input.value) putText('!' + cmd) }
}
const shellNode = e => el('step sh', `<div class="sh-h">${e.wait ? '<i class="spin"></i>' : ICON.terminal}<code>${esc(e.text)}</code><span>${e.wait ? '' : [e.code ? (e.late ? 'stopped after 2 minutes' : `exit ${e.code}`) : '', e.ms > 1500 ? fmtDur(e.ms) : ''].filter(Boolean).join(' · ')}</span></div>${e.out ? `<pre${e.code ? ' class="bad"' : ''}>${esc(e.out)}</pre>` : ''}`)

// Compaction is Claude Code's own /compact, run on the bee's session
function compact(note) {
  if (A.engine !== 'claude') return toast('Only Claude Code bees can compact')
  if (!A.sessionId) return toast('Nothing to compact yet')
  if (A.status === 'running' || A.status === 'paused') return toast('Wait for this round to finish')
  act('run', ('/compact ' + (note || '')).trim(), { relay: false })
}
$('#cmeter').addEventListener('click', () => compact(''))

// Slash commands
const SLASH = [
  ['/model', 'Switch model or agent', arg => (arg ? typedModel(arg) : toggleModelMenu(true))],
  ['/effort', 'How hard it thinks: low, medium, high, xhigh, max', arg => typedEffort(arg)],
  ['/compact', 'Summarise the conversation to free up context', arg => compact(arg)],
  ['/new', 'New session', () => act('newSession')],
  ['/stop', 'Stop', () => act('stop')],
  ['/diff', 'View changes', () => setTab('changes')],
  ['/files', 'Browse files', () => setTab('files')],
  ['/media', 'Pictures, documents, pages, video and audio in the folder', () => setTab('media')],
  ['/attach', 'Attach file', pickFiles],
  ['/term', 'Show or hide the terminal', () => toggleTerm()],
]
let slashSel = 0, slashList = []
function runSlash(text) {
  const [cmd, ...rest] = text.split(/\s+/), c = SLASH.find(x => x[0] === cmd)
  if (!c) return false
  input.value = ''; grow(); hideSlash(); updSend()
  c[2](rest.join(' '))
  return true
}
const hideSlash = () => { $('#slash').hidden = true }
// @ on its own lists the bees; a few letters also find chats and files. A bee that is alone sees its files right away
let men = null, menSeq = 0
async function updMention() {
  const pos = input.selectionStart, mm = input.value.slice(0, pos).match(/(?:^|\s)@([^\s@]*)$/), seq = ++menSeq
  if (!mm) { if (men) { men = null; hideSlash() } return }
  const people = peopleFor(mm[1]), found = mm[1] || !people.length ? await hive.call('findFiles', ID, mm[1]) : []
  if (seq !== menSeq) return
  const items = [...people, ...(Array.isArray(found) ? found : []).map(fileItem)]
  if (!items.length) { men = null; return hideSlash() }
  men = { start: pos - mm[1].length - 1, end: pos, items, sel: 0 }
  renderMention()
}
// A file by its name, with the folder it is in beside it
function fileItem(p) {
  const dir = p.endsWith('/'), parts = p.replace(/\/$/, '').split('/'), name = parts.pop()
  return { kind: 'Files', icon: dir ? ICON.folder : ICON.doc, label: name, sub: parts.join('/'), text: '@' + p, more: dir }
}
function renderMention() {
  const m = $('#slash')
  m.innerHTML = men.items.map((x, i) => `${x.kind !== (men.items[i - 1] || {}).kind ? `<div class="at-h">${x.kind}</div>` : ''}<button class="mi f${i === men.sel ? ' on' : ''}" data-f="${i}"><i class="at-i">${x.icon}</i><b class="ell">${esc(x.label)}</b>${x.sub ? `<span class="ell">${esc(x.sub)}</span>` : ''}</button>`).join('')
  m.hidden = false
  if (men.sel) m.querySelector('.on').scrollIntoView({ block: 'nearest' }); else m.scrollTop = 0
}
function pickMention(i) {
  const x = men.items[i], v = input.value, head = v.slice(0, men.start) + x.text + (x.more ? '' : ' ')
  input.value = head + v.slice(men.end); input.selectionStart = input.selectionEnd = head.length
  men = null; hideSlash(); grow(); updSend(); keepDraft(); input.focus()
  if (x.more) updMention()          // keep going into the folder
}
// ↑ / ↓ on an empty box walk back through what you sent
const sent = []
let histAt = -1
function history(step) {
  const i = histAt + step
  if (i < -1 || i >= sent.length) return false
  histAt = i
  input.value = i < 0 ? '' : sent[sent.length - 1 - i]
  grow(); updSend(); input.selectionStart = input.selectionEnd = input.value.length
  return true
}
function updSlash() {
  const v = input.value
  if (!/^\/\S*$/.test(v)) { if (!men) hideSlash(); return }
  men = null
  slashList = [...SLASH.filter(x => x[0].startsWith(v)), ...skillSlash(v.slice(1))]
  if (!slashList.length) return hideSlash()
  slashSel = Math.min(slashSel, slashList.length - 1)
  const m = $('#slash')
  m.innerHTML = slashList.map((x, i) => `<button class="mi${i === slashSel ? ' on' : ''}" data-s="${i}"><code>${esc(x[0])}</code><span class="ell">${esc(x[1])}</span></button>`).join('')
  m.hidden = false; m.querySelector('.on')?.scrollIntoView({ block: 'nearest' })
}
$('#slash').addEventListener('click', e => {
  const f = e.target.closest('[data-f]')
  if (f && men) return pickMention(+f.dataset.f)
  const b = e.target.closest('[data-s]'); if (b) { pickSlash(+b.dataset.s); input.focus() }
})

let woken = 0                                             // the search of the wikis gets ready while the user writes
input.addEventListener('input', () => { if (Date.now() - woken > 60000) { woken = Date.now(); hive.call('wikiWake', ID) } keepDraft(); grow(); slashSel = 0; histAt = -1; updSlash(); updMention(); updSend() })
input.addEventListener('keydown', e => {
  if (e.isComposing) return
  if (e.key === 'Tab' && e.shiftKey) { e.preventDefault(); return cyclePerm() }
  if (men && !$('#slash').hidden) {
    if (e.key === 'ArrowDown') { e.preventDefault(); men.sel = (men.sel + 1) % men.items.length; return renderMention() }
    if (e.key === 'ArrowUp') { e.preventDefault(); men.sel = (men.sel + men.items.length - 1) % men.items.length; return renderMention() }
    if (e.key === 'Escape') { men = null; return hideSlash() }
    if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') { e.preventDefault(); return pickMention(men.sel) }
  } else if (!$('#slash').hidden) {
    if (e.key === 'ArrowDown' || e.key === 'Tab') { e.preventDefault(); slashSel = (slashSel + 1) % slashList.length; return updSlash() }
    if (e.key === 'ArrowUp') { e.preventDefault(); slashSel = (slashSel + slashList.length - 1) % slashList.length; return updSlash() }
    if (e.key === 'Escape') return hideSlash()
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); return pickSlash(slashSel) }
  }
  if (e.key === 'ArrowUp' && (!input.value || histAt >= 0) && history(1)) return e.preventDefault()
  if (e.key === 'ArrowDown' && histAt >= 0 && history(-1)) return e.preventDefault()
  if (e.key === 'Enter') { const does = onEnter(e, S.settings.enterLine); if (does) send(does === 'now') }
})

document.addEventListener('click', () => { toggleModelMenu(false); togglePermMenu(false) })          // the model menu: picker.js

$('#relay-toggle').addEventListener('click', () => act('chatRelay', '', { on: !A.chatRelay }))

const PERM = { plan: 'Plan', ask: 'Ask', safe: 'Auto-edit', auto: 'Auto', full: 'Allow all' }
const PERM_ICON = { plan: 'list', ask: 'ask', safe: 'edit', auto: 'zap', full: 'shield' }
const permNow = () => permAs(eng(), A.permission)
function togglePermMenu(open = $('#perm-menu').hidden) {
  const m = $('#perm-menu')
  m.hidden = !open
  if (!open) return
  m.style.left = comp.offsetLeft + 'px'
  m.innerHTML = permsOf(eng()).map(k => `<button class="mi" data-pm="${k}">${ICON[PERM_ICON[k]]}<div><b>${PERM[k]}</b><span>${esc(permHint(eng(), k))}</span></div>${permNow() === k ? `<span class="ck">${ICON.check}</span>` : ''}</button>`).join('')
}
$('#perm').addEventListener('click', e => { e.stopPropagation(); togglePermMenu() })
$('#perm-menu').addEventListener('click', e => { const b = e.target.closest('[data-pm]'); if (b) call('setPermission', ID, b.dataset.pm) })
// Shift-Tab steps through the modes that still ask or plan; Allow all is only reachable from the menu
function cyclePerm() {
  const ring = ['ask', 'safe', 'auto', 'plan'].filter(k => permsOf(eng()).includes(k)), i = ring.indexOf(permNow())
  if (ring.length < 2) return
  call('setPermission', ID, ring[(i + 1) % ring.length])
}
function renderFoot() {
  const lead = isLead(), next = Team.downOf(S.agents, A.id).map(x => x.name).join(', ')
  drawPill()
  const cx = A.context, cb = $('#cmeter'), pct = cx && cx.used && cx.window ? Math.min(100, Math.round(cx.used / cx.window * 100)) : null
  cb.hidden = !(cx && cx.used && A.sessionId)
  if (cb._p !== pct) { cb._p = pct; cb.innerHTML = `<svg viewBox="0 0 16 16"><circle class="a" cx="8" cy="8" r="6.2"/><circle class="b" cx="8" cy="8" r="6.2" pathLength="100" stroke-dasharray="${pct || 0} 100"/></svg>` }
  cb.className = 'tool' + (pct >= 80 ? ' warn' : '')
  cb.title = cx ? `${pct != null ? `Context ${pct}% full: ` : ''}${fmtTok(cx.used || 0)}${cx.window ? ' of ' + fmtTok(cx.window) : ''} in this session.${A.engine === 'claude' ? ' Claude Code compacts on its own when it fills up; click to compact now.' : ''}` : ''
  const pm = permNow(), ph = ICON[PERM_ICON[pm]] + (pm === 'plan' ? 'Plan' : '')
  if ($('#perm')._h !== ph) { $('#perm')._h = ph; $('#perm').innerHTML = ph }
  $('#perm').className = 'tool ' + pm; $('#perm').title = `${PERM[pm] || ''}: ${permHint(eng(), pm)}${permsOf(eng()).length > 2 ? ' (Shift-Tab to switch)' : ''}`
  const rt = $('#relay-toggle')
  rt.hidden = !lead
  rt.className = 'tool' + (A.chatRelay ? ' on' : '')
  const rh = `${ICON[A.chatRelay ? 'right' : 'chat']}<span class="ell">${esc(A.chatRelay ? `Then ${next}` : `Only ${A.name}`)}</span>`
  if (rt._h !== rh) { rt._h = rh; rt.innerHTML = rh }
  rt.title = A.chatRelay ? `${next} takes over when ${A.name} is done with a message. Click to have only ${A.name} answer` : `Only ${A.name} answers. Click to have ${next} take over afterwards`
  // Hint line (by priority)
  const mate = S.agents.find(m => m.id !== A.id && m.workspace === A.workspace && ['running', 'paused'].includes(m.status) && !Team.layerOf(S.agents, A.id).includes(m))
  const q = A.queue ? A.queue.filter(x => !x.mine).length : 0, ups = Team.upIds(A).length, leadBee = Team.leadOf(S.agents, A.id)
  $('#hint').textContent = mate && A.status !== 'running' ? `${mate.name} is using this folder; your message will queue${q ? ` (${q})` : ''}`
    : hears() ? 'It waits for you: what you send reaches it right away'
    : isBang(input.value.trim()) ? `${keysFor().send} runs it in this folder; ${A.plain ? engOf(A.engine).label : A.name} reads what comes out with your next message`
    : A.status === 'running' ? (input.value.trim() ? `${keysFor().send} queues it · ${keysFor().now} sends it now` : (A.queue || []).some(x => x.mine) ? `${keysFor().now} interrupts and sends what is queued` : 'What you send now waits for this round')
    : A.status === 'paused' ? 'Paused'
    : A.status === 'setup' ? 'Setting up the repo…'
    : lead ? (A.chatRelay ? `${next} takes over when ${A.name} is done` : `${next} does not take over after this`)
    : ups ? `Only ${A.name} handles this; nothing is passed on. Ask ${leadBee ? leadBee.name : 'the lead'} to run the whole chain`
    : q ? `${q} queued` : ''
  updSend()
}
setInterval(() => { if (A && A.status === 'running' && !document.hidden && !away()) updWorking() }, 1000)

function renderAll() { renderHead(); renderApprovals(); renderCards(); renderFoot(); updWorking() }

// Images, long messages, long output
document.addEventListener('click', e => {
  const img = e.target.closest('img[data-img]')
  if (img) { if (e.metaKey) return void call('revealPath', ID, img.dataset.img); setTab('files'); return void openFile(img.dataset.img).then(renderTree) }
  const made = e.target.closest('[data-made], [data-made-more], [data-made-all]')
  if (made) {
    if (made.dataset.madeAll != null) return setTab('changes')
    if (made.dataset.madeMore != null) { made.parentElement.querySelectorAll('.chg-f[hidden]').forEach(n => { n.hidden = false }); return made.remove() }
    return void showPath(made.dataset.made, false)
  }
  const fp = e.target.closest('[data-fp]')
  if (fp) {
    const l = fp._loc
    if (fp.tagName === 'A' || (l && fp.closest('summary'))) e.preventDefault()
    if (!l || !getSelection().isCollapsed) return
    if (e.metaKey || (l.rel == null && l.dir)) return void call('revealPath', ID, fp.dataset.fp)
    if (l.rel == null) { setTab('files'); return void openFile(l.abs, l.line).then(renderTree) }      // outside the folder: read it, nothing to select in the tree
    return void showPath(l.rel, l.dir, l.line)
  }
})
document.addEventListener('keydown', e => {
  if (EMBED && e.metaKey && !e.shiftKey && /^[kjnti1-9]$/.test(e.key)) { e.preventDefault(); return parent.postMessage({ hive: 'key', key: e.key }, '*') }
  if (EMBED && e.metaKey && e.shiftKey && /^[ta]$/i.test(e.key)) { e.preventDefault(); return parent.postMessage({ hive: 'key', key: e.key.toUpperCase(), shift: true }, '*') }      // the main window's own shortcuts
  if (e.metaKey && e.key === '1') { e.preventDefault(); setTab('chat') }
  if (e.metaKey && e.key === '2') { e.preventDefault(); setTab('changes') }
  if (e.metaKey && e.key === '3') { e.preventDefault(); setTab('files') }
  if (e.metaKey && e.key === '4') { e.preventDefault(); setTab('media') }
  if (e.ctrlKey && !e.metaKey && e.code === 'Backquote') { e.preventDefault(); return void (e.shiftKey ? (showTerm(true), newTerm()) : toggleTerm()) }
  if (e.target.closest && e.target.closest('#term')) return          // keys typed in the terminal belong to the shell
  if (e.key === 'Escape' && tab === 'media' && !e.defaultPrevented && !$('#ctx')) { e.preventDefault(); if (M.cur) closeMedia(); else setTab('chat') }
  if (e.metaKey && e.key === 'b') { e.preventDefault(); setSide($('#tree').hidden) }
  // Esc leaves the file and goes back to the conversation, unless it is closing something smaller first
  if (e.key === 'Escape' && tab === 'files' && !e.defaultPrevented && !$('#ctx') && !(e.target.closest && e.target.closest('#tree input, #v-find')) && !($('#v-find') && !$('#v-find').hidden)) { e.preventDefault(); setTab('chat') }
  if (e.metaKey && !e.shiftKey && e.key === 's' && tab === 'files') { e.preventDefault(); saveFile() }
  if (e.metaKey && !e.shiftKey && e.key === 'f' && tab === 'files' && F.cur && F.cur.kind === 'text') { e.preventDefault(); openFind() }
  if (e.metaKey && ((e.shiftKey && e.key.toLowerCase() === 'f') || (!e.shiftKey && e.key === 'p'))) { e.preventDefault(); setSearch(true) }
  if (e.metaKey && e.key === 'Backspace' && F.sel && !F.sel.startsWith('/') && F.mode === 'tree' && !$('#tree').hidden && !e.target.closest('input, textarea, [contenteditable]')) { e.preventDefault(); trashPath(F.sel, F.selDir) }
})

// Arriving from the Files page: show that file, selected in the tree when it lies in the folder
async function openFromOutside(p, line = 0) {
  const l = await hive.call('locate', ID, [p]), hit = Array.isArray(l) && l[0]
  if (!hit) return toast('That file is no longer there', 'err')
  if (hit.rel != null) return showPath(hit.rel, hit.dir, line)
  setTab('files', EMBED); await openFile(hit.abs); renderTree()
}

// Arriving from a search: show the latest place in the conversation that mentions the text, selected
async function findInChat(q) {
  setTab('chat')
  const low = q.toLowerCase()
  while (older && !tl.textContent.toLowerCase().includes(low)) { const was = older; await loadOlder(); if (older === was) break }
  input.blur(); getSelection().removeAllRanges()
  const shut = [...tl.querySelectorAll('details:not([open])')], runs = [...tl.querySelectorAll('.runs:not(.open)')]          // the search does not look into folded steps
  shut.forEach(d => { d.open = true }); runs.forEach(d => d.classList.add('open'))
  const hit = window.find(q, false, true, true), here = d => hit && d.contains(getSelection().anchorNode)
  shut.forEach(d => { if (!here(d)) d.open = false }); runs.forEach(d => { if (!here(d)) d.classList.remove('open') })
  if (!hit) return toast('Not in the part of the conversation shown here')
  const n = getSelection().anchorNode, el = n && (n.nodeType === 1 ? n : n.parentElement)
  if (el && !tl.contains(el)) { getSelection().removeAllRanges(); return }
  if (el) el.scrollIntoView({ block: 'center' })
}

// ───────── Media ─────────
// Everything in the folder that is meant to be looked at or listened to, newest first. cur: the one being previewed
const M = { data: null, kind: 'all', cur: null }
const MKINDS = [['all', 'All'], ['image', 'Images'], ['video', 'Video'], ['audio', 'Audio'], ['web', 'Web pages'], ['doc', 'Docs']]
const extOf = p => (/\.([A-Za-z0-9]{1,8})$/.exec(p) || ['', ''])[1].toLowerCase()
const mUrl = m => fileUrl(m.abs) + '?' + Math.round(m.mtime)          // a re-made file shows, not the cached one
async function loadMedia(quiet) {
  if (!M.data && !quiet) renderMedia()
  let r = null
  try { r = await hive.call('media', ID) } catch {}
  if (!r || !r.items) { if (!quiet) toast((r && r.error) || 'Could not read the folder', 'err'); return }
  M.data = r
  if (M.cur) { const again = r.items.find(m => m.rel === M.cur.rel); if (!again) M.cur = null; else if (again.mtime === M.cur.mtime) return; else M.cur = again }
  renderMedia()
}
function mediaCard(m, i) {
  const ext = extOf(m.rel)
  const thumb = m.kind === 'image' ? `<img loading="lazy" src="${esc(mUrl(m))}" alt="">`
    : m.kind === 'video' ? `<video preload="metadata" muted src="${esc(mUrl(m))}#t=0.1"></video><span class="badge">${ICON.play}</span>`
      : `<span class="ext">${esc(ext)}</span>`
  return `<button class="mcard" data-m="${i}" title="${esc(m.rel)}"><div class="mthumb k-${m.kind}">${thumb}${m.kind === 'image' || m.kind === 'video' ? `<span class="badge r">${esc(ext)}</span>` : ''}</div>
    <div class="mcap"><b>${esc(baseOf(m.rel))}</b><span>${esc([parentOf(m.rel), fmtSize(m.size), ago(m.mtime)].filter(Boolean).join(' · '))}</span></div></button>`
}
function renderMedia() {
  const el = $('#media'), d = M.data
  if (M.cur) return renderMediaView()
  if (!d) { el.innerHTML = '<div class="note">Looking through the folder…</div>'; return }
  const n = k => (k === 'all' ? d.items.length : d.items.filter(m => m.kind === k).length)
  if (M.kind !== 'all' && !n(M.kind)) M.kind = 'all'
  M.shown = d.items.filter(m => M.kind === 'all' || m.kind === M.kind)
  const chips = MKINDS.filter(([k]) => k === 'all' || n(k)).map(([k, label]) => `<button class="mchip${M.kind === k ? ' on' : ''}" data-mk="${k}">${label} <span class="n">${n(k)}</span></button>`).join('')
  el.innerHTML = `<div class="mbar">${chips}<span class="grow"></span><button class="btn sm ghost" data-mv="refresh">Refresh</button></div>`
    + (d.items.length ? `<div class="mgrid">${M.shown.map(mediaCard).join('')}${d.more ? `<div class="mfoot">Showing the newest ${d.items.length}. ${d.more} older ones are not listed</div>` : ''}</div>`
      : '<div class="note">No pictures, documents, web pages, video or audio in this folder yet</div>')
}
async function renderMediaView() {
  const el = $('#media'), m = M.cur, ext = extOf(m.rel)
  const asText = m.kind === 'doc' && ['md', 'markdown', 'txt', 'csv', 'tsv'].includes(ext), inFiles = m.kind === 'image' || m.kind === 'web' || asText
  const bar = `<div class="vbar"><button class="btn sm ghost vback" data-mv="back" title="Back to the list (Esc)">← Media</button><span class="grow ell" title="${esc(m.abs)}">${esc(m.rel)}</span><span class="sz">${fmtSize(m.size)}</span>`
    + (inFiles ? `<button class="btn sm ghost" data-mv="files" title="Open in the Files tab">${m.kind === 'image' ? 'In Files' : 'Edit'}</button>` : '') + `<button class="btn sm" data-mv="open" title="Open in its own app">Open</button><button class="btn sm icon ghost" data-mv="reveal" title="Show in Finder">${ICON.finder}</button></div>`
  let body = ''
  if (m.kind === 'image') body = `<div class="stage"><div class="vimg"><img src="${esc(mUrl(m))}" alt=""></div></div>`
  else if (m.kind === 'video') body = `<div class="stage"><video controls src="${esc(mUrl(m))}"></video></div>`
  else if (m.kind === 'audio') body = `<div class="stage"><audio controls src="${esc(mUrl(m))}"></audio></div>`
  else if (m.kind === 'web') body = `<iframe sandbox="allow-scripts" src="${esc(mUrl(m))}"></iframe>`          // the page runs on its own: no access to this window, links do not leave it
  else if (asText) {
    const r = await hive.call('readFile', ID, m.rel).catch(() => null)
    if (M.cur !== m) return
    if (!r || r.kind !== 'text') body = '<div class="note">This file could not be read as text. Use Open to see it in its own app</div>'
    else body = (ext === 'md' || ext === 'markdown' ? `<div class="mdoc md">${renderMd(r.text, parentOf(m.abs), S.home)}</div>` : `<pre class="mdoc">${esc(r.text)}</pre>`) + (r.cut ? '<div class="note">Only the first 400 KB is shown</div>' : '')
  } else body = `<div class="note">${esc(ext.toUpperCase())} files are not previewed here. Use Open to see it in its own app</div>`
  el.innerHTML = `${bar}<div class="mview">${body}</div>`
}
// Leaving a preview stops whatever is playing
function stopMedia() { document.querySelectorAll('#media video, #media audio').forEach(v => { try { v.pause() } catch {} }) }
function closeMedia() { stopMedia(); M.cur = null; renderMedia() }
$('#media').addEventListener('click', e => {
  const k = e.target.closest('[data-mk]'), c = e.target.closest('[data-m]'), v = (e.target.closest('[data-mv]') || { dataset: {} }).dataset.mv
  if (k) { M.kind = k.dataset.mk; return renderMedia() }
  if (c) { M.cur = M.shown[+c.dataset.m] || null; return renderMedia() }
  if (v === 'refresh') return void loadMedia()
  if (!M.cur) return
  const m = M.cur
  if (v === 'back') closeMedia()
  else if (v === 'open') call('openMedia', ID, m.rel)
  else if (v === 'reveal') call('revealPath', ID, m.rel)
  else if (v === 'files') { stopMedia(); showPath(m.rel, false) }
})

// ───────── Terminal panel ─────────
// Shells in the bee's folder, under the conversation. Hiding the panel keeps them running; closing a tab ends that shell
const T = { list: [], cur: '', timer: 0 }
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim()
const termTheme = () => ({ background: cssVar('--c-box'), foreground: cssVar('--c-text'), cursor: cssVar('--c-text'), cursorAccent: cssVar('--c-box'), selectionBackground: cssVar('--act'),
  green: cssVar('--c-ok'), yellow: cssVar('--c-wait'), red: cssVar('--c-err'), magenta: cssVar('--c-relay-ink'), brightBlack: cssVar('--c-faint'), ...THEME.term(THEME.now()) })
const curTerm = () => T.list.find(t => t.tid === T.cur)
function fitTerm() {
  const t = curTerm()
  if (!t || $('#term').hidden) return
  try { t.fit.fit() } catch {}
  if (t.cols !== t.x.cols || t.rows !== t.x.rows) { t.cols = t.x.cols; t.rows = t.x.rows; hive.call('termResize', ID, t.tid, t.cols, t.rows) }
}
function addTerm(tid, title, buf) {
  const el = document.createElement('div'); el.className = 'tx'; $('#t-scr').appendChild(el)
  const x = new Terminal({ fontFamily: '"JetBrains Mono", Menlo, monospace', fontSize: 12.5, lineHeight: 1.25, cursorBlink: true, scrollback: 5000, macOptionIsMeta: true, theme: termTheme(), minimumContrastRatio: 4.5, allowProposedApi: false })
  const fit = new FitAddon.FitAddon(); x.loadAddon(fit); x.open(el)
  x.attachCustomKeyEventHandler(e => !(e.ctrlKey && e.code === 'Backquote'))          // ⌃` is ours: it hides the panel
  x.onData(d => hive.call('termWrite', ID, tid, d))
  if (buf) x.write(buf)
  T.list.push({ tid, x, fit, el, title: title || 'shell', busy: false })
  pickTerm(tid)
}
async function newTerm(what) {
  const r = await call('termNew', ID, 80, 24, what)
  if (r && r.tid) addTerm(r.tid)
}
function pickTerm(tid) {
  T.cur = tid
  for (const t of T.list) t.el.hidden = t.tid !== tid
  renderTermTabs()
  requestAnimationFrame(() => { fitTerm(); const t = curTerm(); if (t && !$('#term').hidden) t.x.focus() })
}
function dropTerm(tid) {
  const i = T.list.findIndex(t => t.tid === tid)
  if (i < 0) return
  const [t] = T.list.splice(i, 1)
  try { t.x.dispose() } catch {} t.el.remove()
  if (!T.list.length) { T.cur = ''; return showTerm(false) }
  if (T.cur === tid) pickTerm(T.list[Math.min(i, T.list.length - 1)].tid); else renderTermTabs()
}
function renderTermTabs() {
  $('#t-tabs').innerHTML = T.list.map(t => `<button class="tab${t.tid === T.cur ? ' on' : ''}${t.busy ? ' busy' : ''}" data-tt="${t.tid}" title="${t.busy ? esc(t.title) + ' is running' : 'Idle'}"><i></i><span class="nm">${esc(t.title)}</span><span class="x" data-tx="${t.tid}" title="Close this terminal">✕</span></button>`).join('')
}
async function pollTerms() {
  if ($('#term').hidden || !T.list.length) return
  const list = await hive.call('termInfo', ID).catch(() => null)
  if (!Array.isArray(list)) return
  let changed = false
  for (const i of list) { const t = T.list.find(x => x.tid === i.tid); if (t && (t.title !== i.title || t.busy !== i.busy)) { t.title = i.title; t.busy = i.busy; changed = true } }
  if (changed) renderTermTabs()
}
function showTerm(on, what) {
  const el = $('#term')
  if (!on) $('#col').classList.remove('term-max')
  el.hidden = !on
  try { localStorage.setItem('hive-term', on ? '1' : '0') } catch {}
  $('#h-btns')._h = ''; renderHead()
  clearInterval(T.timer)
  if (!on) return void input.focus()
  T.timer = setInterval(pollTerms, 1500)
  $('#t-cwd').textContent = tilde(A.sessionCwd || A.workspace || '', S.home)
  if (!T.list.length || what) newTerm(what); else pickTerm(T.cur || T.list[0].tid)
}
// ⌃`: show and focus; when the terminal already has the keyboard, hide
function toggleTerm() {
  const el = $('#term'), inside = !el.hidden && el.contains(document.activeElement)
  if (el.hidden) showTerm(true)
  else if (inside || !curTerm()) showTerm(false)
  else curTerm().x.focus()
}
// A reloaded window finds its shells still running
async function restoreTerms() {
  const list = await hive.call('termList', ID).catch(() => null)
  if (!Array.isArray(list) || !list.length) return
  let open = '0'
  try { open = localStorage.getItem('hive-term') || '0' } catch {}
  for (const t of list) addTerm(t.tid, t.title, t.buf)
  if (open === '1') showTerm(true)
}
{
  const ic2 = d => ic(d)
  $('#t-new').innerHTML = ICON.plus; $('#t-hide').innerHTML = ICON.x
  $('#t-send').innerHTML = ic2('<path d="M8 12.5V4M4.5 7.5L8 4l3.5 3.5"/>'); $('#t-ext').innerHTML = ic2('<path d="M9.5 3H13v3.5M13 3L7.5 8.5M11.5 9.5V12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1h2.5"/>')
  $('#t-max').innerHTML = ic2('<path d="M4 10l4-4 4 4"/>')
  let h = 250
  try { h = +localStorage.getItem('hive-term-h') || 250 } catch {}
  $('#term').style.height = h + 'px'
  $('#t-grip').addEventListener('mousedown', e => {
    e.preventDefault()
    const y0 = e.clientY, h0 = $('#term').offsetHeight
    const move = ev => { $('#term').style.height = Math.max(90, Math.min(h0 + y0 - ev.clientY, innerHeight - 220)) + 'px' }
    const up = () => { removeEventListener('mousemove', move); removeEventListener('mouseup', up); try { localStorage.setItem('hive-term-h', $('#term').offsetHeight) } catch {} }
    addEventListener('mousemove', move); addEventListener('mouseup', up)
  })
  new ResizeObserver(() => fitTerm()).observe($('#t-scr'))
  hive.on('look', o => THEME.set(o))
  window.addEventListener('hive-theme', () => { for (const t of T.list) t.x.options.theme = termTheme() })
  $('#term .tbar').addEventListener('click', e => {
    const x = e.target.closest('[data-tx]'), tt = e.target.closest('[data-tt]'), b = (e.target.closest('[data-t]') || { dataset: {} }).dataset.t
    if (x) return void hive.call('termClose', ID, x.dataset.tx).then(() => dropTerm(x.dataset.tx))
    if (tt) return pickTerm(tt.dataset.tt)
    if (b === 'new') newTerm()
    else if (b === 'hide') showTerm(false)
    else if (b === 'ext') call('terminal', ID)
    else if (b === 'max') { const on = $('#col').classList.toggle('term-max'); $('#t-max').title = on ? 'Restore' : 'Maximize'; $('#t-max').style.transform = on ? 'rotate(180deg)' : '' }
    else if (b === 'send') {
      const sel = curTerm() ? curTerm().x.getSelection().replace(/[ \t]+$/gm, '').trim() : ''
      if (!sel) return toast('Select some text in the terminal first')
      $('#col').classList.remove('term-max')
      input.value = (input.value ? input.value.replace(/\n*$/, '\n\n') : '') + '```\n' + sel + '\n```\n'
      input.dispatchEvent(new Event('input', { bubbles: true })); input.focus()
    }
  })
}

// ───────── Boot ─────────
// In the main window the last chats stay loaded, and only one or two are on screen
let stale = false
const away = () => EMBED && !document.body.offsetWidth          // the width of the window itself stays what it was
new ResizeObserver(() => { if (stale && !away()) { stale = false; renderAll(); if (tab === 'changes' && changesData) renderChanges() } }).observe(document.documentElement)
const wrapCode = () => document.body.classList.toggle('wrap', !!S.settings.wrapCode)
async function boot() {
  if (typeof hive === 'undefined') { if (!sessionStorage.getItem('again')) { sessionStorage.setItem('again', '1'); location.reload() } return }      // the frame was reached into while it loaded: load it once more
  sessionStorage.removeItem('again')
  S = await hive.call('init')
  addSkins(S.skins); setSkin(S.settings.skin); wrapCode()
  takeBees(S, S)
  A = find1(ID)
  if (!A) { document.documentElement.classList.add('up'); document.body.innerHTML = '<div class="note" style="padding:80px;text-align:center">This chat is gone</div>'; return }
  const TABS = ['chat', 'changes', 'files', 'media'], tab0 = new URLSearchParams(location.search).get('tab')
  if (tab0 !== 'chat' && TABS.includes(tab0)) setTab(tab0)
  const log = await hive.call('log', ID)
  if (log && log.entries && log.entries.length) addPage(log)
  else emptyChat()
  takeDraft()
  document.documentElement.classList.add('up')
  renderAll(); renderView(); toBottom(); input.focus()
  const file0 = new URLSearchParams(location.search).get('file')
  if (diffAt && tab === 'changes' && changesData) renderChanges()
  if (file0) setTimeout(() => openFromOutside(file0), 250)
  const find0 = new URLSearchParams(location.search).get('find')
  if (find0) setTimeout(() => findInChat(find0), 250)
  let side = '1'
  try { side = localStorage.getItem('hive-side') || '1' } catch {}
  if (side === '1' && !EMBED && innerWidth >= 760) { $('#tree').hidden = false; openFiles() }
  hive.on('agents', d => {
    takeBees(S, d)
    const me = find1(ID)
    if (!me) return window.close()
    const was = A.status
    A = me
    if (away()) { stale = true; return }                // kept at hand but not on screen: drawn when it comes back
    renderAll()
    if (tab === 'changes' && was !== A.status && changesData) renderChanges()
  })
  hive.on('engines', list => { S.engines = list; drawPill(); menuNews() })
  for (const k of ['tasks', 'spaces', 'projects']) hive.on(k, v => { S[k] = v; renderAll() })
  hive.on('settings', st => { S.settings = st; wrapCode(); if (!away()) renderFoot() })
  hive.on('log-changed', id => { if (id === ID) reloadLog() })
  hive.on('entry', ({ id, entry }) => { if (id === ID) addEntry(entry, true) })
  hive.on('partial', p => { if (p.id === ID) setLive(p.end ? null : p) })
  hive.on('toggleTerm', id => { if (!id || id === ID) toggleTerm() })
  hive.on('term', ({ tid, data }) => { const t = T.list.find(x => x.tid === tid); if (t) t.x.write(data) })
  hive.on('termExit', tid => dropTerm(tid))
  restoreTerms()
  if (EMBED) window.addEventListener('message', e => {
    const d = e.data || {}
    if (e.source !== parent || d.hive !== 'show') return
    if (typeof d.beside === 'boolean') return document.body.classList.toggle('beside', d.beside)
    if (d.diff) diffAt = d.diff
    if (typeof d.scope === 'string') setScope(d.scope)
    if (d.moved) { remap(d.moved[0], d.moved[1]); refreshFiles(); tellFile() }
    if (d.own) { setTab('files', true); openOwn(d.own) }
    if (d.pr) newPr().then(ok => ok && loadChanges())
    if (d.at) putText((input.value.trim() ? input.value.replace(/\s*$/, ' ') : '') + `@${d.at} `)
    if (d.tab && !d.own) setTab(TABS.includes(d.tab) ? d.tab : 'chat', !!d.file)
    if (d.find) findInChat(d.find)
    if (d.term) showTerm(true, d.term === 'teams' ? d.term : '')
    if (d.make) { setTab('files'); startNew('file') }
    if (d.file) openFromOutside(d.file, d.line)
    if (d.text) suggest(d.text)
    if (d.focus && !d.file && !d.own && !d.find && !d.term && !d.make && tab === 'chat' && !$('#asks .ask1')) input.focus()
  })
  if (EMBED) parent.postMessage({ hive: 'up' }, '*')
  hive.on('tab', t => setTab(TABS.includes(t) ? t : 'chat'))
  hive.on('find', q => findInChat(q))
  hive.on('file', p => openFromOutside(p))
}
