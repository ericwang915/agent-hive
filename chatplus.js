// Chat page, part two: what waits above the message box (questions, a usage limit, the queue, tasks), going back and forking, quoting, drafts, notes on a
// diff, pull requests. Loaded after chat.js, which owns the page; it starts the page at the end
'use strict'

// ───────── Lines in the conversation ─────────
const undone = new Set()                                  // what was taken back; said later in the log than the line itself
const memKey = e => `${e.key} ${e.oid}`
function memoryEntry(e) {
  if (e.op === 'undo') { undone.add(memKey(e)); for (const box of [tl, $('#tl')]) for (const n of box.querySelectorAll('.memline')) if (n.dataset.k === memKey(e)) n.classList.add('off'); return null }
  const n = el('memline' + (undone.has(memKey(e)) ? ' off' : ''), `${ICON.brain}<span class="grow ell"><b>${e.op === 'drop' ? 'Forgot' : 'Remembered'}</b> ${e.key === 'hive' ? '<span class="mk">shared</span> ' : e.key !== beeId1() && find1(e.key) ? `<span class="mk">${esc(find1(e.key).name)}</span> ` : ''}${esc(e.text)}</span><button class="lnk" data-undo="1">Undo</button>`)
  n.dataset.k = memKey(e); n.dataset.key = e.key; n.dataset.oid = e.oid; n.dataset.op = e.op
  return n
}
// What Gardener did to a skill. One that is there opens from here
const skillEntry = e => el('memline', `${ICON.sprout}<span class="grow ell"><b>${{ write: 'Wrote', change: 'Changed', give: 'Gave', away: 'Put away', back: 'Brought back', remove: 'Removed' }[e.op]}</b> <span class="mk">${esc(e.name)}</span> ${!e.to ? '' : `${esc(e.to)}: `}${esc(e.text)}</span>${!e.to || !EMBED ? '' : `<button class="lnk" data-skill="${esc(e.name)}">Open</button>`}`)
// In a project, without a bee: where it works, and what it knows
function emptyTalk() {
  const sp = A.space && (S.spaces || []).find(x => x.id === A.space)
  tl.innerHTML = `<div id="empty"><div class="face">${beeFace(A, 46)}</div><b class="round">New chat in ${esc(A.name)}</b><div class="say">${sp ? `Works in the workspace ${esc(sp.name)}.` : 'Works in the project\'s own folder.'} It knows the notes and skills of the project, and keeps no memory of its own.</div></div>`
  drawMarks()
}
function emptyChat() {
  if (A.plain) return emptyTalk()
  const bee = find1(beeId1()) || A, court = bee.staff && COURT[bee.staff], about = court ? court.what(bee.name) : String(bee.soul || '').split('\n').map(l => l.replace(/^[#>*\s-]+/, '').trim()).find(Boolean) || `Ask ${A.name} anything. It remembers what matters across its chats.`
  tl.innerHTML = `<div id="empty" style="--c:${esc(A.color)}"><div class="face">${beeFace(A, 46, 'happy', 'idle')}</div><b class="round">${A.bee ? `Start a chat with ${esc(A.name)}` : esc(A.name)}</b><div class="say">${esc(about)}</div>${court ? courtCan(bee.staff) + `<div class="try">${court.ask.map(t => `<button data-try="${esc(t)}">${esc(t.trim())}</button>`).join('')}</div>` : ''}</div>`
  for (const b of tl.querySelectorAll('[data-try]')) b.onclick = () => suggest(b.dataset.try)
  drawMarks()
}
async function reloadLog() {
  const p = await hive.call('log', ID)
  tl.innerHTML = ''; sent.length = 0; undone.clear(); STEPS.length = 0; lost.clear(); older = 0
  if (p && p.entries && p.entries.length) addPage(p); else emptyChat()
  renderAll(); toBottom()
}

// ───────── Steps ─────────
// The to-do list a CLI keeps for the task at hand, read from its own tool calls
const STEPS = []
function stepsFrom(e) {
  const i = e.input || {}
  if (e.sub) return
  if (/^TodoWrite$/i.test(e.name) && Array.isArray(i.todos)) STEPS.splice(0, STEPS.length, ...i.todos.map((t, k) => ({ id: String(k + 1), text: String(t.content || t.text || ''), st: t.status })))
  else if (e.name === 'TaskCreate' && i.subject) { if (STEPS.length && STEPS.every(s => s.st === 'completed')) STEPS.length = 0; STEPS.push({ id: String((STEPS.base = (STEPS.base || 0) + 1)), text: String(i.subject), st: 'pending' }) }
  else if (e.name === 'TaskUpdate' && i.taskId) { const s = STEPS.find(x => x.id === String(i.taskId)); if (s && i.status === 'deleted') STEPS.splice(STEPS.indexOf(s), 1); else if (s && i.status) s.st = i.status }
  else return
  if (A) renderSteps()
}
let stepsOpen = false
function renderSteps() {
  const box = $('#steps'), mine = (S.tasks || []).filter(t => t.bee === beeId1() && t.status !== 'done' && (t.chat === ID || t.status === 'doing'))
  const left = STEPS.filter(s => s.st !== 'completed'), show = (left.length && A.status !== 'idle') || mine.length
  const key = JSON.stringify([show, stepsOpen, STEPS, mine])
  if (box._k === key) return
  box._k = key; box.hidden = !show
  if (!show) return
  const now = STEPS.find(s => s.st === 'in_progress') || left[0], done = STEPS.length - left.length
  const mark = st => `<i class="sm ${st === 'completed' || st === 'done' ? 'ok' : st === 'in_progress' || st === 'doing' ? 'go' : ''}"></i>`
  box.innerHTML = `<button class="st-h" data-steps="1">${ICON.list}<b>${STEPS.length && left.length ? `Step ${Math.min(done + 1, STEPS.length)} of ${STEPS.length}` : `${mine.length} task${mine.length === 1 ? '' : 's'}`}</b><span class="ell grow">${esc(now && left.length ? now.text : mine[0] ? mine[0].text : '')}</span><span class="car${stepsOpen ? ' open' : ''}">${ICON.caret}</span></button>`
    + (stepsOpen ? `<div class="st-l">${left.length ? STEPS.map(s => `<div class="${s.st === 'completed' ? 'done' : ''}">${mark(s.st)}<span>${esc(s.text)}</span></div>`).join('') : ''}${mine.length ? (left.length ? '<div class="st-t">On its task list</div>' : '') + mine.map(t => `<div>${mark(t.status)}<span class="grow">${esc(t.text)}</span><button class="lnk" data-tdone="${t.id}">Done</button></div>`).join('') : ''}</div>` : '')
}

// ───────── Cards above the message box ─────────
const clockIn = t => { const m = Math.max(0, Math.round((t - Date.now()) / 60000)); return m < 1 ? 'any moment now' : m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` }
let qEdit = '', picks = new Set()
function renderCards() { renderAsks(); renderLimit(); renderQueue(); renderSteps() }
function renderAsks() {
  const box = $('#asks'), q = (A.asks || [])[0], n = (A.asks || []).length, key = q ? q.id : '', of = n > 1 ? `1 of ${n}` : ''
  if (box._k === key) { if (q && box.querySelector('.n').textContent !== of) box.querySelector('.n').textContent = of; return }      // another question came in behind: what is being written here stays
  box._k = key; picks = new Set()
  if (!q) return void (box.innerHTML = '')
  const had = saved(askKey(), null), mine = had && had.q === q.id ? had : { text: '', picks: [] }          // begun before the page was loaded again
  for (const o of mine.picks) if (q.options.includes(o)) picks.add(o)
  box.innerHTML = `<div class="approval ask1" tabindex="-1"><div class="ttl">${ICON.ask}<div class="grow">${esc(q.question).replace(/\n/g, '<br>')}</div><span class="n">${of}</span>${q.later ? `<button class="btn sm icon ghost" data-q="drop" title="Leave it">${ICON.x}</button>` : ''}</div>
    ${q.options.length ? `<div class="opts">${q.options.map((o, i) => `<button class="opt${picks.has(o) ? ' on' : ''}" data-q="pick" data-i="${i}"><i>${i + 1}</i><span>${esc(o)}</span></button>`).join('')}</div>` : ''}
    <div class="own"><input type="text" id="q-text" placeholder="${q.options.length ? 'Or write your own answer' : 'Your answer'}" spellcheck="false" value="${esc(mine.text)}"><button class="btn primary" data-q="send">Answer</button></div></div>`
  const at = document.activeElement
  if (document.hasFocus() && !input.value.trim() && (!at || at === document.body || at === input)) $(q.options.length ? '#asks .ask1' : '#q-text').focus()      // not away from something the user is writing in
}
// An answer that was begun is still there after a restart
const askKey = () => 'ask:' + ID
function keepAsk() { const q = (A.asks || [])[0], t = $('#q-text'); try { q && t && (t.value || picks.size) ? keep(askKey(), { q: q.id, text: t.value, picks: [...picks] }) : localStorage.removeItem(askKey()) } catch {} }
$('#asks').addEventListener('input', keepAsk)
async function answerNow(text) { const q = (A.asks || [])[0]; if (q && text) await call('answer', ID, q.id, text); input.focus() }
$('#asks').addEventListener('click', e => {
  const b = e.target.closest('[data-q]'), q = (A.asks || [])[0]
  if (!b || !q) return
  if (b.dataset.q === 'drop') return void call('askDrop', ID, q.id)
  if (b.dataset.q === 'pick') {
    const o = q.options[+b.dataset.i]
    if (!q.many) return void answerNow(o)
    picks.has(o) ? picks.delete(o) : picks.add(o); b.classList.toggle('on', picks.has(o)); return keepAsk()
  }
  answerNow([...q.options.filter(o => picks.has(o)), $('#q-text').value.trim()].filter(Boolean).join('; '))
})
$('#asks').addEventListener('keydown', e => {
  if (e.isComposing) return
  const q = (A.asks || [])[0], own = e.target.id === 'q-text'
  if (e.key === 'Enter' && (own || e.target.matches('.ask1'))) { e.preventDefault(); return void $('#asks [data-q="send"]').click() }
  if (!q || own || e.metaKey || e.ctrlKey || e.altKey) return
  if (q.options[+e.key - 1]) { e.preventDefault(); $(`#asks [data-i="${+e.key - 1}"]`).click() }
  else if (e.key.length === 1 && e.key !== ' ') $('#q-text').focus()          // the first letter of an answer of their own
})
function renderLimit() {
  const box = $('#limit'), l = A.limit && A.limit.until ? A.limit : null, html = !l ? '' : `<div class="lcard">${ICON.clock}<div class="grow"><b>Usage limit reached</b><div>${l.auto ? `Goes on by itself ${l.guess ? '' : `${esc(midText(new Date(l.until)))}, `}${clockIn(l.until)}` : `It is over ${esc(midText(new Date(l.until)))}. It waits for you`}</div></div>
    <button class="btn sm" data-l="now">Try now</button>${l.auto ? '<button class="btn sm ghost" data-l="off">Do not go on by itself</button>' : '<button class="btn sm ghost" data-l="on">Go on by itself</button><button class="btn sm ghost" data-l="drop">Drop it</button>'}</div>`
  if (box._h !== html) { box._h = html; box.innerHTML = html }
}
$('#limit').addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) call('limit', ID, b.dataset.l) })
setInterval(() => { if (A && A.limit) renderLimit() }, 30000)

const qOpen = () => { const t = $('#q-edit'); return t ? t.closest('[data-qid]').dataset.qid : '' }      // the card being edited, as it is on screen
const HELD = { stopped: 'On hold since you stopped it', failed: 'On hold: the last round failed', restart: 'On hold since the restart' }
const QWHY = { schedule: 'Scheduled run', event: 'Event', handoff: 'Taken over from the bee before', feedback: 'Review feedback', queen: 'From Queen', room: 'From a group', bee: 'From another bee', resume: 'Resume' }
function renderQueue() {
  const box = $('#queue'), list = A.queue || [], mine = list.filter(q => q.mine), rest = list.filter(q => !q.mine), now = mine.length && !A.qhold && onRound()
  const key = JSON.stringify([mine.map(q => [q.id, q.prompt]), rest.length, A.qhold, qEdit, now])
  if (box._k === key || (qEdit && qOpen() === qEdit && mine.some(q => q.id === qEdit))) return      // a card being edited is left alone
  box._k = key
  if (!mine.some(q => q.id === qEdit)) qEdit = ''
  const btn = (a, icon, title) => `<button class="btn sm icon ghost" data-qa="${a}" title="${title}">${icon}</button>`
  box.innerHTML = (mine.length || rest.length ? `<div class="qh"><b>${mine.length ? `Queued · ${mine.length}` : 'Next'}</b><span class="grow ell">${A.qhold && mine.length ? HELD[A.qhold] || 'On hold' : qEdit ? 'They wait while you edit' : ''}${rest.length ? `${mine.length ? ' · ' : ''}${rest.length} more: ${esc([...new Set(rest.map(q => QWHY[q.why] || 'Run'))].join(', '))}` : ''}</span>${A.qhold && mine.length ? '<button class="btn sm primary" data-qa="resume">Send them</button>' : ''}${now ? '<button class="btn sm" data-qa="now" title="Interrupts the round (⌘↩)">Send now</button>' : ''}${mine.length ? '<button class="btn sm ghost" data-qa="clear">Clear</button>' : ''}</div>` : '')
    + mine.map(q => (qEdit === q.id ? `<div class="qc edit" data-qid="${q.id}"><textarea id="q-edit" rows="3" spellcheck="false">${esc(q.prompt)}</textarea><div class="row"><span class="grow"></span><button class="btn sm ghost" data-qa="cancel">Cancel</button><button class="btn sm primary" data-qa="save">Save</button></div></div>`
      : `<div class="qc" draggable="true" data-qid="${q.id}"><span class="tx">${esc(q.prompt.slice(0, 400))}</span>${btn('now', ICON.up, 'Send now: interrupts the round')}${btn('edit', ICON.edit, 'Edit')}${btn('remove', ICON.x, 'Remove')}</div>`)).join('')
  const t = $('#q-edit')
  if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length) }
}
// Another card is opened while one is being edited: that one is saved first
function qStart(id) { const was = qOpen(), v = was && $('#q-edit').value, q = was && (A.queue || []).find(x => x.id === was); qDo('hold', id); if (q && was !== id && v.trim() && v !== q.prompt) qDo('edit', was, v); qEdit = id; $('#queue')._k = ''; renderQueue() }
const qDo = (op, id, arg) => call('queue', ID, op, id, arg)
async function qSave() {
  const id = qEdit, v = $('#q-edit').value, r = await hive.call('queue', ID, 'edit', id, v)
  qEdit = ''; $('#queue')._k = ''; renderQueue()
  if (!r || !r.error) return
  if ((A.queue || []).some(q => q.id === id)) return toast(r.error, 'err')
  putText(v + (input.value ? '\n\n' : ''), true); toast('It was sent meanwhile. What you wrote is in the message box')
}
window.addEventListener('pagehide', () => { if (qEdit) hive.call('queue', ID, 'free', qEdit) })
$('#queue').addEventListener('click', e => {
  const b = e.target.closest('[data-qa]'), c = e.target.closest('[data-qid]'), id = c && c.dataset.qid
  if (!b) { if (c && !c.classList.contains('edit') && getSelection().isCollapsed) qStart(id); return }
  const k = b.dataset.qa
  if (k === 'edit') qStart(id)
  else if (k === 'cancel') { qDo('free', qEdit); qEdit = ''; $('#queue')._k = ''; $('#queue').innerHTML = ''; renderQueue() }
  else if (k === 'save') qSave()
  else qDo(k, k === 'now' && !id ? (A.queue.find(q => q.mine) || {}).id : id)
})
$('#queue').addEventListener('keydown', e => {
  if (e.target.id !== 'q-edit' || e.isComposing) return
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); qSave() }
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); $('#queue [data-qa="cancel"]').click() }
})
let qDrag = ''
$('#queue').addEventListener('dragstart', e => { const c = e.target.closest && e.target.closest('.qc'); if (!c) return; qDrag = c.dataset.qid; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-hive-queue', qDrag) })
$('#queue').addEventListener('dragover', e => { const c = e.target.closest('.qc'); if (!qDrag || !c) return; e.preventDefault(); document.querySelectorAll('.qc.over').forEach(x => x.classList.remove('over')); if (c.dataset.qid !== qDrag) c.classList.add('over') })
$('#queue').addEventListener('drop', e => { const c = e.target.closest('.qc'); if (qDrag && c && c.dataset.qid !== qDrag) { e.preventDefault(); qDo('move', qDrag, (A.queue || []).findIndex(q => q.id === c.dataset.qid)) } })
document.addEventListener('dragend', () => { qDrag = ''; document.querySelectorAll('.qc.over').forEach(x => x.classList.remove('over')) })

$('#steps').addEventListener('click', e => {
  const d = e.target.closest('[data-tdone]')
  if (d) return void call('taskSet', d.dataset.tdone, { status: 'done' })
  if (e.target.closest('[data-steps]')) { stepsOpen = !stepsOpen; renderSteps() }
})

// ───────── Going back, forking ─────────
// Words to begin with
const suggest = text => putText(withHint(input.value, text))
function putText(text, front) { input.value = front && input.value ? text + input.value : text; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus() }
const FILE_ST = { A: 'would go', M: 'goes back', D: 'comes back' }
async function goBack(t) {
  const r = await call('rewindInfo', ID, t)
  if (!r) return
  const f = r.files, n = f ? f.length : 0
  const pick = await popup(`<h3 class="round">Go back to this message?</h3>
    <p>What came after it leaves this chat and is kept as a chat of its own. The message is put back into the box, to change and send again.${r.exact ? '' : ' The session cannot be picked up at that point, so a new one starts and is told what was said so far.'}</p>
    ${f === null ? '<p class="dim">The files of that moment were not kept, so only the chat can go back.</p>' : n ? `<details class="fl"><summary>${n} file${n === 1 ? '' : 's'} changed since</summary>${f.slice(0, 200).map(x => `<div><code class="ell">${esc(x.file)}</code><span>${FILE_ST[x.st] || 'goes back'}</span></div>`).join('')}</details>` : '<p class="dim">No file has changed since.</p>'}
    <div class="acts"><button class="btn ghost" data-v="">Cancel</button><span class="grow"></span>${n ? '<button class="btn" data-v="files">Files only</button><button class="btn" data-v="chat">Chat only</button><button class="btn primary" data-v="both">Chat and files</button>' : '<button class="btn primary" data-v="chat">Go back</button>'}</div>`)
  if (!pick || !pick.v) return
  const got = await call('rewind', ID, t, { chat: pick.v !== 'files', files: pick.v !== 'chat' })
  if (got && got.text) putText(got.text)
  else if (got) toast('Files put back')
}
async function forkAt(t) {
  const r = await call('fork', ID, t || 0)
  if (r) openChat(r.id, r.text)
}
// A good answer goes into a wiki, with the question it answers: one at once, or a choice of them
async function keepIn(step, btn) {
  const list = await call('wikisOf', ID)
  if (!Array.isArray(list)) return
  if (!list.length) return toast('This bee has no wiki. Give it one on the Wiki page')
  let q = step; while (q && !q.matches('.step.user')) q = q.previousElementSibling
  const keep = async w => { if (await call('wikiKeep', ID, w.id, q ? q._text || '' : '', step._text || '')) toast(`Kept in ${w.name}. The Librarian works it in`) }
  const r = btn.getBoundingClientRect()
  popMenu(r.left, r.bottom + 4, list.map(w => ({ label: `Keep in ${w.name}`, icon: ICON.book, run: () => keep(w) })))
}
// Another chat, in the main window when this page sits in it
const openChat = (id, text) => (EMBED ? parent.postMessage({ hive: 'open', id, text: text || '' }, '*') : hive.call('openWindow', id))
$('#pane-chat').addEventListener('click', async e => {
  const wiki = e.target.closest('a[href^="#wiki/"]')
  if (wiki) { e.preventDefault(); const [, id, p] = wiki.getAttribute('href').split('/').map(decodeURIComponent); return void call('wikiGo', id, p) }
  const u = e.target.closest('[data-ua]'), m = e.target.closest('[data-undo]'), o = e.target.closest('[data-open]')
  if (o) return openChat(o.dataset.open)
  const sk = e.target.closest('[data-skill]'); if (sk) return parent.postMessage({ hive: 'skill', name: sk.dataset.skill }, '*')
  if (m) { const n = m.closest('.memline'); return void call('memUndo', ID, n.dataset.key, n.dataset.oid, n.dataset.op) }
  if (!u) return
  const step = u.closest('.step'), t = +step.dataset.t
  const k = u.dataset.ua, copy = async v => { try { await navigator.clipboard.writeText(v); u.innerHTML = ICON.check; setTimeout(() => { u.innerHTML = ICON.copy }, 1200) } catch {} }
  if (k === 'copy') copy(step._text || '')
  else if (k === 'code') copy(u.closest('pre').querySelector('code').textContent)
  else if (k === 'more') { step.querySelector('.u-box').classList.remove('clip'); u.remove() }
  else if (k === 'quote') quote(String(step._text || '').slice(0, 1200))
  else if (k === 'top') { let n = step; while (n && !n.matches('.step.user')) n = n.previousElementSibling; if (n) jumpTo(n) }
  else if (k === 'keep') keepIn(step, u)
  else if (k === 'fork') forkAt(t)
  else if (k === 'forkall') forkAt(0)
  else if (A.status === 'running' || A.status === 'paused') toast('Stop this round first')
  else goBack(t)
})
$('#pane-chat').addEventListener('contextmenu', e => {
  const a = e.target.closest('.step.a'), u = e.target.closest('.step.user[data-t]'), sel = getSelection().toString().trim()
  if (!a && !u && !sel) return
  e.preventDefault()
  popMenu(e.clientX, e.clientY, [
    ...(sel ? [{ label: 'Copy', run: () => navigator.clipboard.writeText(sel) }, { label: 'Quote in the message', run: () => quote(sel) }] : [{ label: 'Copy', run: () => navigator.clipboard.writeText((a ? a.querySelector('.md') : u.querySelector('.u-box')).innerText) }]),
    ...(a && a._text ? [{ label: 'Copy the answer as Markdown', run: () => navigator.clipboard.writeText(a._text) }] : []),
    ...(u ? [null, { label: 'Fork from here', run: () => forkAt(+u.dataset.t) }, { label: 'Go back to here…', run: () => goBack(+u.dataset.t) }] : []),
    null, { label: 'Fork this chat', run: () => forkAt(0) },
  ])
})

// ───────── Quoting ─────────
function quote(text) { putText(text.split('\n').map(l => '> ' + l).join('\n') + '\n\n' + input.value); input.setSelectionRange(input.value.length, input.value.length) }
const qBtn = document.createElement('button')
qBtn.id = 'quote'; qBtn.hidden = true; qBtn.innerHTML = `${ICON.quote}Quote`
document.body.appendChild(qBtn)
document.addEventListener('mouseup', e => {
  if (e.target === qBtn || qBtn.contains(e.target)) return
  setTimeout(() => {
    const s = getSelection(), n = s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement)
    if (s.isCollapsed || s.toString().trim().length < 3 || !n || !$('#tl').contains(n)) return void (qBtn.hidden = true)
    const r = s.getRangeAt(0).getBoundingClientRect()
    qBtn.hidden = false
    qBtn.style.left = Math.max(8, Math.min(innerWidth - 90, r.left + r.width / 2 - 36)) + 'px'; qBtn.style.top = Math.max(50, r.top - 36) + 'px'
  }, 0)
})
document.addEventListener('mousedown', e => { if (!qBtn.contains(e.target)) qBtn.hidden = true })
pane.addEventListener('scroll', () => { qBtn.hidden = true }, { passive: true })
qBtn.addEventListener('click', () => { const t = getSelection().toString().trim(); qBtn.hidden = true; if (t) quote(t) })

// ───────── Drafts ─────────
// What was typed and not sent is still there after a restart
let draftTimer = null
function keepDraft() {
  clearTimeout(draftTimer)
  draftTimer = setTimeout(() => { try { const k = 'draft:' + ID; input.value.trim() || atts.length ? localStorage.setItem(k, JSON.stringify({ text: input.value.slice(0, 100000), atts })) : localStorage.removeItem(k) } catch {} }, 250)
}
function takeDraft() {
  let d = null
  try { d = JSON.parse(localStorage.getItem('draft:' + ID) || 'null') } catch {}
  if (d && !input.value) { input.value = d.text || ''; atts = Array.isArray(d.atts) ? d.atts : []; renderAtts(); grow() }
}

// ───────── / skills, @ bees and chats ─────────
let SK = null
async function loadSkills() {
  const f = await hive.call('beeFiles', ID).catch(() => null)
  SK = { hive: f && Array.isArray(f.skills) ? f.skills : [], claude: [] }
  if (A.engine === 'claude' && !A.noSkills) { const s = await hive.call('claudeSetup').catch(() => null); if (s && Array.isArray(s.skills)) SK.claude = s.skills }
}
function skillSlash(q) {
  if (!SK) { SK = { hive: [], claude: [] }; loadSkills().then(updSlash); return [] }
  const low = q.toLowerCase(), hit = n => !low || n.toLowerCase().includes(low), used = new Set(SLASH.map(x => x[0].slice(1)))
  return [...SK.hive.filter(s => hit(s.name)).map(s => ['/' + s.name, s.sub || 'Skill', null, `Use the skill ${s.name}: `]), ...SK.claude.filter(n => hit(n) && !used.has(n) && !n.startsWith('hive-')).map(n => ['/' + n, 'Claude Code skill', null, `/${n} `])].slice(0, 30)
}
function pickSlash(i) {
  const x = slashList[i]
  if (!x) return
  if (!x[3]) return void runSlash(x[0])
  hideSlash(); input.value = x[3]; grow(); updSend(); keepDraft(); input.focus(); input.setSelectionRange(input.value.length, input.value.length)
}
function peopleFor(q) {
  const low = q.toLowerCase(), me = beeId1(), hit = s => String(s || '').toLowerCase().includes(low)
  const bees = S.agents.filter(b => b.id !== me && hit(b.name)).slice(0, low ? 6 : 30).map(b => ({ kind: 'Bees', icon: beeFace(b, 22), label: b.name, text: '@' + b.name }))
  const list = low && A.engine === 'claude' ? S.chats.filter(c => c.bee === me && c.id !== ID && c.kind !== 'look' && hit(c.title)).slice(0, 4).map(c => ({ kind: 'Chats', icon: ICON.chat, label: c.title, text: `the chat "${c.title}" (${c.id})` })) : []
  return [...bees, ...list]
}

// ───────── Notes on a diff ─────────
let NOTES = []
try { NOTES = JSON.parse(localStorage.getItem('notes:' + ID) || '[]') } catch {}
const saveNotes = () => { try { NOTES.length ? localStorage.setItem('notes:' + ID, JSON.stringify(NOTES)) : localStorage.removeItem('notes:' + ID) } catch {} }
const noteBox = n => `<div class="dnote" data-nid="${n.id}"><span class="grow">${esc(n.text)}</span><button class="btn sm icon ghost" data-n="edit" title="Edit">${ICON.edit}</button><button class="btn sm icon ghost" data-n="drop" title="Remove">${ICON.x}</button></div>`
// The lines of a diff with the line number each has now (a removed line: the one it had)
function diffHtml(chunk) {
  const lines = chunk.split('\n'), at = lines.findIndex(l => l.startsWith('@@')), file = (/^diff --git a\/.* b\/(.*)$/m.exec(chunk) || [])[1] || ''
  if (at < 0) return `<div class="h">${esc(lines.find(l => /^(Binary|new file|deleted file|rename)/.test(l)) || 'No text changes')}</div>`
  let was = 0, now = 0
  return lines.slice(at).map(l => {
    const h = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(l)
    if (h) { was = +h[1]; now = +h[2]; return `<div class="h">${esc(l)}</div>` }
    if (l.startsWith('\\')) return `<div class="h">${esc(l)}</div>`
    const n = l[0] === '-' ? was++ : now++
    if (l[0] === ' ') was++
    return `<div class="${l[0] === '+' ? 'p' : l[0] === '-' ? 'm' : ''} l" data-n="${n}" data-s="${l[0] === '-' ? 'old' : 'new'}"><button class="addn" title="Write a note on this line">+</button>${esc(l) || ' '}</div>`
      + NOTES.filter(x => x.file === file && x.to === n && x.side === (l[0] === '-' ? 'old' : 'new')).map(noteBox).join('')
  }).join('')
}
function noteForm(after, n) {
  const old = $('.dform'); if (old) old.remove()
  const f = el('dform', `<textarea rows="2" placeholder="What should change here?" spellcheck="false">${esc(n.text || '')}</textarea><div class="row"><span class="grow"></span><button class="btn sm ghost" data-n="cancel">Cancel</button><button class="btn sm primary" data-n="save">Save note</button></div>`)
  f._n = n; after.after(f); f.querySelector('textarea').focus()
}
$('#changes').addEventListener('click', e => {
  const b = e.target.closest('.addn'), k = e.target.closest('[data-n]:not(.l)'), pr = e.target.closest('[data-pr]')
  if (b) {
    const l = b.parentElement, file = l.closest('details').dataset.f, s = getSelection()
    // several lines selected: the note is about all of them
    const all = !s.isCollapsed && l.closest('.diff').contains(s.anchorNode) ? [...l.closest('.diff').querySelectorAll('.l')].filter(x => s.containsNode(x, true) && x.dataset.s === l.dataset.s) : []
    const set = all.includes(l) ? all : [l]
    return noteForm(set[set.length - 1], { file, side: l.dataset.s, from: +set[0].dataset.n, to: +set[set.length - 1].dataset.n, code: set.map(x => x.textContent.slice(2)).join('\n').slice(0, 600) })
  }
  if (pr) return prDo(pr.dataset.pr)
  if (!k) return
  const op = k.dataset.n, box = k.closest('.dnote'), f = k.closest('.dform')
  if (op === 'cancel') f.remove()
  if (op === 'save') { const t = f.querySelector('textarea').value.trim(), n = f._n; if (!t) return; NOTES = NOTES.filter(x => x.id !== n.id); NOTES.push({ ...n, id: n.id || Math.random().toString(36).slice(2, 9), text: t }); saveNotes(); renderChanges() }
  if (op === 'edit') noteForm(box, NOTES.find(x => x.id === box.dataset.nid))
  if (op === 'drop') { NOTES = NOTES.filter(x => x.id !== box.dataset.nid); saveNotes(); renderChanges() }
  if (op === 'send') act('run', notesText(), {}).then(r => { if (r) { NOTES = []; saveNotes(); renderChanges(); setTab('chat') } })          // they stay when the bee cannot start
})
$('#changes').addEventListener('keydown', e => { const f = e.target.closest('.dform'); if (!f || e.isComposing) return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.querySelector('[data-n="save"]').click() } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); f.remove() } })
const notesText = () => 'Please look at these notes on your changes:\n\n' + [...NOTES].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.from - b.from)).map(n => `File: ${n.file}\nLine${n.to !== n.from ? `s: ${n.from}-${n.to}` : `: ${n.from}`}${n.side === 'old' ? ' (removed)' : ''}\n${n.code.split('\n').map(l => '> ' + l).join('\n')}\nNote: ${n.text}`).join('\n\n')

// ───────── Pull request ─────────
let PR = null, prBusy = false
async function loadPr() {
  if (prBusy || !changesData || !changesData.repo || !changesData.origin) return
  prBusy = true
  const r = await hive.call('prStatus', ID).catch(() => null)
  prBusy = false
  if (r && !r.error) { PR = r.none ? null : r; if (tab === 'changes') renderPr() }
}
const PR_ST = { OPEN: 'Open', DRAFT: 'Draft', MERGED: 'Merged', CLOSED: 'Closed' }, REVIEW = { APPROVED: 'approved', CHANGES_REQUESTED: 'changes requested', REVIEW_REQUIRED: 'waiting for review' }
function renderPr() {
  const box = $('#prbar')
  if (!box) return
  box.hidden = !PR
  if (!PR) return
  const n = s => PR.checks.filter(c => c.st === s).length, bad = n('bad'), wait = n('wait')
  box.innerHTML = `<span class="prs s-${PR.state}">${PR_ST[PR.state] || PR.state}</span><button class="lnk ell" data-pr="open" title="Open on GitHub">#${PR.number} ${esc(PR.title)}</button><span class="dim">${[PR.checks.length ? (bad ? `<b class="bad">${bad} check${bad === 1 ? '' : 's'} failed</b>` : wait ? `${wait} check${wait === 1 ? '' : 's'} running` : 'Checks passed') : '', REVIEW[PR.review] || '', PR.conflict ? '<b class="bad">Conflicts with the base</b>' : ''].filter(Boolean).join(' · ')}</span><span class="grow"></span>
    ${bad ? `<button class="btn sm primary" data-pr="fix">Fix checks</button>` : ''}${PR.conflict ? '<button class="btn sm" data-pr="conflict">Resolve conflicts</button>' : ''}<button class="btn sm icon ghost" data-pr="again" title="Look again">${ICON.refresh}</button>`
}
async function prDo(k) {
  if (k === 'open') return void call('openLink', PR.url)
  if (k === 'again') return loadPr()
  if (k === 'conflict') { act('run', `Pull request #${PR.number} conflicts with its base branch. Fetch the base, merge it into this branch and resolve the conflicts so that both sides keep working. Run the tests. Do not push; tell me what you decided.`, {}); return setTab('chat') }
  if (k === 'fix') { const b = $('[data-pr="fix"]'); b.disabled = true; b.textContent = 'Reading the logs…'; const ok = await call('fixChecks', ID); b.disabled = false; b.textContent = 'Fix checks'; if (ok) setTab('chat') }
}
async function newPr() {
  const got = await popup(`<h3 class="round">Open a pull request</h3><label>Title<input type="text" name="title" spellcheck="false" placeholder="Writing it from the commits…"></label><label>Description<textarea name="body" rows="9" spellcheck="false"></textarea></label><label class="check"><input type="checkbox" name="draft">As a draft</label>
    <div class="acts"><button class="btn ghost" data-v="">Cancel</button><span class="grow"></span><button class="btn primary" data-v="go">Push and open</button></div>`, async d => {
    const r = await hive.call('prText', ID).catch(() => null), t = d.querySelector('[name=title]'), b = d.querySelector('[name=body]')
    t.placeholder = 'Empty: taken from the commits'
    if (r && !r.error) { if (!t.value) t.value = r.title || ''; if (!b.value) b.value = r.body || '' }
  })
  if (!got || got.v !== 'go') return false
  const r = await call('openPr', ID, { title: got.title.trim(), body: got.body, draft: got.draft })
  if (r) toast(r.url ? `Pushed ${r.branch}, opening the PR` : `Pushed ${r.branch}`)
  return !!r
}
async function writeCommit(b) {
  b.disabled = true; const was = b.innerHTML; b.textContent = 'Writing…'
  const r = await call('commitText', ID)
  b.disabled = false; b.innerHTML = was
  if (r && r.text && $('#c-msg')) { $('#c-msg').value = r.text; growMsg() }
}
function growMsg() { const m = $('#c-msg'); if (m) { m.style.height = 'auto'; m.style.height = Math.min(200, m.scrollHeight + 2) + 'px' } }

// A card that comes up above the message box takes room from the conversation: whoever was at its end stays there
let pinned = true
pane.addEventListener('scroll', () => { if (!away()) pinned = nearBottom() }, { passive: true })
new ResizeObserver(() => { if (pinned) toBottom() }).observe(pane)
// A picture has no size until it is there, and then pushes down what is under it
pane.addEventListener('load', e => { if (pinned && e.target.tagName === 'IMG') toBottom() }, true)
pane.addEventListener('toggle', () => { if (!away()) pinned = nearBottom() }, true)          // steps that were opened are being read

boot()
