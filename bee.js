// Main window: a bee's page (its chat, and beside it Home, Memory and Skills) and a project's page. Loaded before app.js, which owns the state
'use strict'
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms) } }
// beeId is the bee whose page is open (the panel is about it), chatId the chat in front: the bee's own id for its Home Chat, else one of its other chats
let beeId = '', chatId = '', splitId = '', beeFrom = '', beeTabs = [], beeTab = 'home', projId = '', panelOpen = true, soulEdit = null
try { panelOpen = localStorage.getItem('bee-panel') !== '0'; beeTab = localStorage.getItem('bee-tab') || 'home'; beeTabs = JSON.parse(localStorage.getItem('bee-tabs') || '[]') } catch {}
const PROJECT_KEY = /^p[0-9a-f]{12}$/
const projById = id => (S.projects || []).find(p => p.id === id)
const projOf = a => (S.projects || []).find(p => p.path === a.workspace)
const beesIn = p => S.agents.filter(a => a.workspace === p.path)
const chatById = id => byId(id) || (S.chats || []).find(c => c.id === id)
const chatsOf = a => (S.chats || []).filter(c => c.bee === a.id)
const allOf = a => [a, ...chatsOf(a)]
const beeOfChat = c => (c.bee ? byId(c.bee) : c)
const chatName = c => (c.bee ? c.title || 'New chat' : 'Home Chat')
// what a bee is doing, over all its chats
const busyOf = a => allOf(a).filter(c => c.status === 'running'), waitsOf = a => allOf(a).filter(chatWaits)
const statusOf = a => (a.status !== 'running' && a.status !== 'setup' && busyOf(a).length ? 'running' : a.status)
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

// ───────── The chat, in a frame ─────────
// The same page as a bee's own window. The last few stay loaded, so a half-written message and the place in the conversation are still there on return
const frames = new Map()
const FRAMES = 8
// Loaded before it is asked for, so that it is there at once. The one that goes first when there are too many
function warmFrame(id) {
  if (frames.has(id) || frames.size >= FRAMES - 2) return
  const f = document.createElement('iframe'), rest = [...frames]
  f.hidden = true; f.src = 'chat.html?' + new URLSearchParams({ id, embed: '1' })
  $('#bee-chat').appendChild(f)
  frames.clear(); frames.set(id, f); for (const [k, x] of rest) frames.set(k, x)
}
function warmFrames() {
  const next = S.agents.map(a => beeLast[a.id] || a.id).sort((x, y) => chatAt(chatById(y)) - chatAt(chatById(x))).find(id => !frames.has(id))
  if (next && frames.size < FRAMES - 2) { warmFrame(next); setTimeout(() => requestIdleCallback(warmFrames), 500) }
}
function showFrame(id, o) {
  const box = $('#bee-chat'), say = m => (f._up ? f.contentWindow.postMessage({ hive: 'show', ...m }, '*') : (f._say = [...(f._say || []), m]))          // one that is still loading hears it when it is up
  let f = frames.get(id)
  if (f) { frames.delete(id); say({ focus: true, tab: o.tab, find: o.find, file: o.file, text: o.text, diff: o.diff, term: o.term, make: o.make }) }
  else {
    f = document.createElement('iframe')
    const q = new URLSearchParams({ id, embed: '1' })
    for (const k of ['tab', 'find', 'file', 'diff']) if (o[k]) q.set(k, o[k])
    if (o.text || o.term || o.make) say({ text: o.text, term: o.term, make: o.make })
    f.src = 'chat.html?' + q
    box.appendChild(f)
  }
  frames.set(id, f)
  for (const k of [...frames.keys()]) if (frames.size > FRAMES && k !== chatId && k !== splitId) dropFrame(k)
  laySplit()
}
// Which chats are in front of the user, for the app: what is said in them is read, and sends no notification
const tellView = () => { const up = view === 'bee' && !(R.open && R.wide); hive.call('viewing', up ? chatId : '', up ? splitId : '') }
// Two chats beside each other: the one in front and splitId
function laySplit() {
  if (splitId && (!chatById(splitId) || splitId === chatId)) splitId = ''
  const two = splitId && frames.has(splitId), head = $('#split-head'), c = two && chatById(splitId)
  $('#bee-chat').classList.toggle('two', !!two)
  for (const [k, x] of frames) { x.hidden = k !== chatId && k !== splitId; x.classList.toggle('second', !!two && k === splitId) }
  head.hidden = !two
  if (two) setHtml(head, `${beeFace(c, 18)}<span class="ell"><b>${esc(c.name)}</b> · ${esc(chatName(c))}</span><span class="grow"></span><button class="btn sm icon ghost" data-act="split-swap" title="Bring it to the front">${ICON.merge}</button><button class="btn sm icon ghost" data-act="split-close" title="Close the second chat">${ICON.x}</button>`)
}
function splitWith(id) {
  if (!chatById(id)) return
  if (id === chatId) { const other = beeTabs.filter(x => x !== id && chatById(x)).pop(); if (!other) return toast('Open a second chat first'); openBee(other) }
  splitId = id; panelTight = false; showFrame(id, {}); renderBee()
  tellView()
}
// The split button of a chat: closes the second chat, or asks which one to put beside it
function splitMenu(f) {
  if (splitId) return ACT['split-close']()
  const r = f.getBoundingClientRect(), here = byId(beeId), more = beeTabs.filter(x => x !== chatId).map(chatById).filter(Boolean).slice(-10)
  showCtx({ clientX: r.right - 260, clientY: r.top + 34, preventDefault() {} }, [
    { label: `New chat with ${here.name}`, icon: ICON.plus, run: async () => { const c = await call('chatNew', beeId, {}); if (c && c.id) { beeTabs.push(c.id); splitWith(c.id) } } },
    more.length && { head: 'Open beside this one' }, ...more.map(c => ({ label: chatName(c) === 'Home' ? c.name : chatName(c), icon: beeFace(c, 16), run: () => splitWith(c.id) })),
  ])
}
function dropFrame(id) { const f = frames.get(id); if (f) { frames.delete(id); f.remove() } }
const reloadFrames = () => { const id = chatId, two = splitId; for (const k of [...frames.keys()]) dropFrame(k); if (view === 'bee' && chatById(id)) { showFrame(id, {}); if (two) { splitId = two; showFrame(two, {}) } } }
window.addEventListener('message', e => {
  const d = e.data || {}, from = [...frames].find(([, f]) => e.source === f.contentWindow)
  if (!from) return
  if (d.hive === 'open' && chatById(String(d.id))) openBee(String(d.id), { text: typeof d.text === 'string' ? d.text.slice(0, 200000) : '' })
  if (d.hive === 'up') { const f = from[1]; f._up = true; for (const m of f._say || []) f.contentWindow.postMessage({ hive: 'show', ...m }, '*'); delete f._say }
  if (d.hive === 'panel') togglePanel()
  if (d.hive === 'split') splitMenu(from[1])
  if (d.hive === 'key' && /^(?:[kjnti1-9]|[TA])$/.test(d.key)) { window.focus(); document.dispatchEvent(new KeyboardEvent('keydown', { key: d.key, metaKey: true, shiftKey: !!d.shift, bubbles: true })) }
})
// In a small window the chat has the room, and the panel shows only when asked for
let panelTight = false
const tight = () => innerWidth < (splitId ? 1800 : 1000), panelOn = () => (tight() ? panelTight : panelOpen)
function togglePanel() {
  if (tight() && !R.open) { panelTight = !panelTight; return renderBee() }
  if (R.open && !R.wide) { closeRoom(); panelOpen = true } else panelOpen = !panelOpen          // a docked group stands where the panel goes
  try { localStorage.setItem('bee-panel', panelOpen ? '1' : '0') } catch {}
  renderBee()
}

// ───────── A bee's page ─────────
function openBee(id, o = {}) {
  const c = chatById(id), bee = c && beeOfChat(c)
  if (!bee && (o.tries || 0) < 30) return void setTimeout(() => openBee(id, { ...o, tries: (o.tries || 0) + 1 }), 50)          // just made: the news of it is on its way
  if (!bee) return toast('No longer exists')
  if (beeId !== bee.id) { soulEdit = null; fileOpen = null; tree = null; if (memEdit === beeId) memEdit = null }
  beeId = bee.id; chatId = id; beeLast[bee.id] = id
  if (c.hand && !o.tab) { beeTab = 'browser'; panelOpen = true }
  if (splitId === id) splitId = ''
  if (!beeTabs.includes(id)) { beeTabs.push(id); saveTabs() }
  try { localStorage.setItem('last-bee', id) } catch {}
  chatSeen[id] = Date.now(); saveChats()
  show('bee')
  showFrame(id, o)
  tellView()
}
// a click on a bee goes to the chat of it that was open last
const beeLast = {}
const openLast = id => openBee(beeLast[id] && chatById(beeLast[id]) ? beeLast[id] : id)
async function newChat(id, engine) { const r = await call('chatNew', id, { engine }); if (r) openBee(r.id) }
const saveTabs = () => { try { localStorage.setItem('bee-tabs', JSON.stringify(beeTabs)) } catch {} }
// The open chats, as tabs above the one in front
function renderStrip() {
  const wait = c => chatWaits(c), fresh = c => chatFresh(c) && c.id !== chatId && c.id !== splitId, plain = beeTabs.map(chatById).filter(Boolean)
  const tab = c => `<div class="bt${c.id === chatId ? ' on' : ''}${c.id === splitId ? ' two' : ''}${fresh(c) ? ' fresh' : ''}" data-chat="${c.id}"><button class="go" data-act="tab-go" data-id="${c.id}" title="${esc(c.name)} · ${esc(chatName(c))}">${c.status === 'running' ? '<span class="spin"></span>' : ''}${beeFace(c, 16)}<span class="ell">${c.bee ? esc(chatName(c)) : esc(c.name)}</span>${wait(c) ? '<span class="ch-dot"></span>' : ''}</button><button class="x" data-act="tab-close" data-id="${c.id}" title="Close this tab">${ICON.x}</button></div>`
  setHtml($('#bee-strip'), `<div class="bts">${plain.map(tab).join('')}</div><button class="ib" data-act="tab-new" title="New chat, or open another bee">${ICON.plus}</button><span class="grow"></span>${panelOn() ? '' : `<button class="ib" data-act="bee-panel" title="Show the panel">${ICON.dock}</button>`}`)
  $('#bee-strip .bt.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })          // with many tabs open
}
// The tabs closed last, to open again. A chat deleted since is passed over
const shutTabs = []
function reopenTab() { let x; while ((x = shutTabs.pop()) && (!chatById(x.id) || beeTabs.includes(x.id)));  if (!x) return toast('No closed chat to open'); beeTabs.splice(Math.min(x.at, beeTabs.length), 0, x.id); openBee(x.id) }
// The chats that wait for the user, the one waiting longest first; pressed again it goes on to the next
const waitingNow = () => [...S.agents, ...(S.keeper ? [S.keeper] : []), ...S.chats].filter(chatWaits).sort((x, y) => chatAt(x) - chatAt(y))
function nextWaiting() { const l = waitingNow(); if (!l.length) return toast('Nothing waits for you'); openBee(l[(l.findIndex(c => view === 'bee' && c.id === chatId) + 1) % l.length].id) }
function closeTab(id) {
  const i = beeTabs.indexOf(id), next = beeTabs[i + 1] || beeTabs[i - 1]
  if (i >= 0) { shutTabs.push({ id, at: i }); if (shutTabs.length > 20) shutTabs.shift() }
  beeTabs = beeTabs.filter(x => x !== id); saveTabs()
  if (id === splitId) splitId = ''
  if (id !== chatId) { dropFrame(id); laySplit(); tellView(); return renderStrip() }
  if (next) openBee(next); else show('hive')
  dropFrame(id)
}
function renderBee() {
  if (view !== 'bee') return
  const a = byId(beeId)
  if (!a) { dropFrame(chatId); beeId = chatId = ''; return show('hive') }
  if (!chatById(chatId)) { dropFrame(chatId); return openBee(beeId) }          // the chat was deleted: back to the Home Chat
  if (!(R.open && R.wide)) for (const c of [chatById(chatId), splitId && chatById(splitId)]) if (c && chatFresh(c)) { chatSeen[c.id] = Date.now(); saveChats() }
  if (a.keeper && !KEEPER_TABS.includes(beeTab)) beeTab = 'home'
  laySplit()
  renderStrip()
  $('#bee-panel').hidden = !panelOn()
  $('#bee-panel').classList.toggle('web', beeTab === 'browser' && Web.has(chatId))
  if (!panelOn() || soulEdit !== null || (memEdit && $('#bee-body #mem-text')) || $('#bee-body :is(#task-new, #bc-msg):focus')) return renderBeeHead(a)      // text being written is left alone
  renderBeeHead(a)
  if (beeTab === 'files') loadBeeFiles()
  if (beeTab === 'changes') loadBeeChanges()
  setHtml($('#bee-body'), beeTab === 'files' ? beeFilesHtml(a) : beeTab === 'changes' ? beeChanges() : beeTab === 'browser' ? '<div id="web"></div>' : beeTab === 'memory' ? beeMemory(a) : beeTab === 'skills' ? beeSkills(a) : beeTab === 'wiki' ? beeWiki(a) : beeTab === 'project' ? beeProject(a) : a.keeper ? keeperHome(a) : beeHome(a))
  if (beeTab === 'browser') Web.draw(chatId)
}
const KEEPER_TABS = ['home', 'browser', 'memory', 'wiki']          // the Librarian has no project, and no skills of its own
function renderBeeHead(a) {
  const own = G ? G.skills.filter(s => s.scope && s.scope.bees.includes(a.id)).length : 0, need = waitsOf(a).length, now = statusOf(a)
  setHtml($('#bee-tabs'), [['home', 'Home', 'house', need], ['files', 'Files', 'files', 0], ['changes', 'Changes', 'branch', ((chatById(chatId) || {}).changes || {}).files || 0], ['browser', 'Browser', 'globe', (chatById(chatId) || {}).hand ? 1 : 0], ['memory', 'Memory', 'brain', 0], ['skills', 'Skills', 'blocks', own], ['wiki', 'Wiki', 'book', 0], ['project', 'Project', 'folder', 0]].filter(([k]) => !a.keeper || KEEPER_TABS.includes(k)).map(([k, l, i, n]) => `<button class="pt${beeTab === k ? ' on' : ''}" data-act="bee-tab" data-k="${k}" title="${l}">${ICON[i]}${beeTab === k ? `<span class="lb">${l}</span>` : ''}${n && (beeTab === k || k === 'home' || k === 'changes' || k === 'browser') ? `<span class="n${k === 'home' || k === 'browser' ? ' hot' : ''}">${n}</span>` : ''}</button>`).join('') + `<span class="grow"></span><button class="ib" data-act="bee-panel" title="Hide this panel">${ICON.dock}</button>`)
  $('#bee-top').hidden = beeTab !== 'home'          // these have a heading of their own
  const n = busyOf(a).length, line = need ? 'Needs you' : now === 'running' ? (n > 1 ? `Working in ${n} chats` : 'Working') : STATUS[a.status] || a.status
  setHtml($('#bee-top'), `<button class="face-b" data-act="bee-look" data-id="${a.bee || a.id}" title="Change how it looks">${pic(a, need ? 'ask' : now === 'running' ? 'run' : a.status === 'error' ? 'err' : '', 36)}</button><div class="grow"><div class="nmrow"><b class="ell">${esc(a.name)}</b>${rankChip(a)}</div><div class="sub ell">${esc(line)} · ${esc(subline(a))}</div></div>${mainBtn(a, true)}${iconBtns(a)}`)
}
// A part of the panel. Its heading folds it, and it stays folded
const shutSecs = new Set(saved('ps-shut', []))
const sec = (title, body, extra = '', n = 0) => { const k = title.replace(/<[^>]*>/g, ''), shut = shutSecs.has(k); return `<div class="ps${shut ? ' shut' : ''}"><div class="ps-h"><button class="fold" data-act="ps-fold" data-k="${k}"><span class="ell">${title}</span>${shut && n ? `<span class="cnt">${n}</span>` : ''}${ICON.caret}</button>${shut ? '' : extra}</div>${shut ? '' : body}</div>` }
const prow = (icon, title, value, attrs = '') => `<${attrs ? 'button' : 'div'} class="pr" ${attrs}>${icon}<span class="t ell">${title}</span><span class="v ell">${value}</span></${attrs ? 'button' : 'div'}>`

function soulHtml(a) {
  if (soulEdit !== null) return sec('Who it is and what it does', `<textarea id="soul-text" data-text="soul:${a.id}" rows="7" maxlength="8000" spellcheck="false" placeholder="You look after the checkout. You write small pull requests, run the tests first, and ask before touching payments.">${esc(soulEdit)}</textarea><div class="acts"><button class="btn sm primary" data-act="soul-save">Save</button><button class="btn sm" data-act="soul-cancel">Cancel</button><span class="faint hint">Given to it at the start of every session</span></div>`)
  return sec('Who it is and what it does', a.soul ? `<button class="soul" data-act="soul-edit" title="Click to edit">${esc(a.soul)}</button>` : '<button class="side-new" data-act="soul-edit">Describe its role, how it works, what it must not do…</button>', a.soul ? `<button class="btn sm icon ghost" data-act="soul-edit" title="Edit">${ICON.edit}</button>` : '')
}
const askCard = c => (c.approvals || []).map(x => `<div class="ask-card"><div class="ttl">${esc(c.name)} wants to use ${esc(x.tool)}${x.desc ? ` <span>· ${esc(x.desc)}</span>` : ''}</div><pre>${esc(x.input)}</pre><div class="acts"><button class="btn sm primary" data-act="room-approve" data-bee="${c.id}" data-id="${x.id}" data-ok="1">Allow</button><button class="btn sm" data-act="room-approve" data-bee="${c.id}" data-id="${x.id}" data-ok="1" data-always="1">Always</button><button class="btn sm danger" data-act="room-approve" data-bee="${c.id}" data-id="${x.id}">Deny</button>${c.bee ? `<span class="grow"></span><button class="lnk ell" data-act="chat" data-id="${c.id}">${esc(chatName(c))}</button>` : ''}</div></div>`).join('')
  + (c.hand ? `<div class="ask-card"><div class="ttl">${esc(c.name)} hands you its browser</div><div class="q">${esc(c.hand)}</div><div class="acts"><button class="btn sm primary" data-act="web-open" data-id="${c.id}">Open the browser</button></div></div>` : '')
  + (c.asks || []).map(q => `<div class="ask-card"><div class="ttl">${esc(c.name)} asks</div><div class="q">${esc(q.question)}</div><div class="acts">${q.many ? '' : q.options.map((o, i) => `<button class="btn sm" data-act="answer" data-bee="${c.id}" data-id="${q.id}" data-i="${i}">${esc(o)}</button>`).join('')}<button class="btn sm ${q.options.length && !q.many ? 'ghost' : 'primary'}" data-act="chat" data-id="${c.id}">Answer in the chat</button></div></div>`).join('')
const whatNow = c => String((c.tail || []).filter(Boolean).pop() || 'Working…').replace(/^[●>]\s*/, '')
function beeHome(a) {
  const p = projOf(a), waits = waitsOf(a), run = busyOf(a), q = allOf(a).flatMap(c => (c.queue || []).map(x => [c, x])), out = []
  const far = waits.filter(c => c.id !== chatId && c.id !== splitId)          // the chat in front shows its own
  if (far.length) out.push(sec('Needs you', far.map(askCard).join('')))
  out.push(soulHtml(a))
  const lim = allOf(a).filter(c => c.limit && c.limit.until)
  if (run.length || q.length || lim.length) out.push(sec('In progress', run.map(c => prow('<span class="spin"></span>', esc(whatNow(c)), esc(chatName(c)), `data-act="chat" data-id="${c.id}"`)).join('') + lim.map(c => prow(ICON.clock, 'Usage limit reached', c.limit.auto ? `goes on ${esc(midText(new Date(c.limit.until)))}` : 'waits for you', `data-act="chat" data-id="${c.id}"`)).join('') + q.map(([c, x]) => prow(ICON.clock, esc(String(x.show || x.prompt || '').split('\n')[0]), 'queued', `data-act="chat" data-id="${c.id}"`)).join('')))
  const tasks = (S.tasks || []).filter(t => t.bee === a.id && t.status !== 'done')
  out.push(sec('Tasks', tasks.map(t => taskRow(t, true)).join('') + `<input type="text" id="task-new" data-bee="${a.id}" maxlength="300" placeholder="Add a task for ${esc(a.name)}" spellcheck="false">`, tasks.length ? `<button class="lnk" data-act="view" data-view="tasks">All tasks</button>` : ''))
  const ideas = ideasOf(a.id), look = a.look || {}
  out.push(sec('Ideas', ideas.map(ideaRow).join('') + (!eng(a.engine).reads ? `<div class="look"><span class="grow"><span class="sub">${esc(eng(a.engine).label)} cannot be told to only read, so ${esc(a.name)} does not look around for ideas</span></span></div>` : `<div class="look"><label class="sw" title="Look around by itself"><input type="checkbox" data-look="${a.id}" ${look.on ? 'checked' : ''}><i></i></label><span class="grow">${look.on ? `Looks around every <select data-look-every="${a.id}">${[8, 12, 16, 20].map(n => `<option ${(look.every || 12) === n ? 'selected' : ''}>${n}</option>`).join('')}</select> hours` : 'Look around by itself'}<span class="sub">Reads its folder and suggests what to do. Changes nothing</span></span><button class="btn sm" data-act="look" data-id="${a.id}" ${chatsOf(a).some(c => c.kind === 'look' && c.status === 'running') ? 'disabled' : ''}>${chatsOf(a).some(c => c.kind === 'look' && c.status === 'running') ? 'Looking…' : 'Look now'}</button></div>`)))
  const ups = upNames(a), downs = Team.downOf(S.agents, a.id), autos = (S.autos || []).filter(x => x.bee === a.id)
  const auto = (scheduled(a) ? prow(ICON.clock, esc(String(a.prompt || 'Run').split('\n')[0]), a.schedOff ? 'paused' : esc(schedMeta(a)), `data-act="edit" data-id="${a.id}"`) : '')
    + autos.map(x => prow(ICON.calendar, esc(x.label), x.on ? esc(schedText(x.schedule)) : 'paused', `data-act="auto-open" data-id="${x.id}"`)).join('')
    + (ups.length ? prow(ICON.branch, `After ${esc(ups.join(', '))}`, a.after && a.after.loop ? 'sends feedback back' : 'picks up', `data-act="edit" data-id="${a.id}"`) : '')
    + downs.map(d => prow(ICON.branch, `Then ${esc(d.name)}`, 'takes over', `data-act="chat" data-id="${d.id}"`)).join('')
  out.push(sec('Automations', auto || `<button class="side-new" data-act="auto-new" data-id="${a.id}">Do something every morning, or when something happens…</button>`, auto ? `<button class="btn sm icon ghost" data-act="auto-new" data-id="${a.id}" title="New automation">${ICON.plus}</button>` : ''))
  const link = ups.length || downs.length ? '' : `data-act="bee-link" data-id="${a.id}"`          // a squad shares one folder
  if (p) out.push(sec('Project', prow(projTile(p, 22), esc(p.name), esc(tilde(p.path, S.home)), 'data-act="bee-tab" data-k="project"'), link && `<button class="btn sm ghost" ${link}>Change</button>`))
  else if (link) out.push(sec('Project', `<button class="side-new" ${link}>Link to a project…</button>`))
  const rooms = R.rooms.filter(r => !queens(r) && r.members.includes(a.id))
  if (rooms.length) out.push(sec('Groups', rooms.map(r => prow(`<span class="ric">${roomIcon(r, 20)}</span>`, esc(r.name), plural(roomBees(r).length, 'bee'), `data-act="room-main" data-id="${r.id}"`)).join('')))
  out.push(filesSec([a.id]))
  return out.join('')
}

// ───────── Files: what the bee is made of, and its folder ─────────
// Its role, memory and skills are files like any other; they are read here and changed in the editor that belongs to them. The folder's own files open in
// the chat's file view, which can edit them
let BF = null, fileOpen = null, tree = null, bfBusy = false
const loadBeeFiles = debounce(async () => {
  if (view !== 'bee' || beeTab !== 'files' || bfBusy) return
  bfBusy = true
  const id = beeId, [f, root] = await Promise.all([hive.call('beeFiles', id), tree && tree.id === chatId ? null : hive.call('ls', chatId, '')])
  bfBusy = false
  if (id !== beeId) return loadBeeFiles()
  if (f && !f.error) BF = { id, ...f }
  if (root && !root.error) tree = { id: chatId, dirs: { '': root }, open: new Set() }
  if (view === 'bee' && beeTab === 'files') { const el = $('#bee-body'), at = el.scrollTop; setHtml(el, beeFilesHtml(byId(beeId))); el.scrollTop = at }
}, 60)
const kb = n => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(1)} MB`)
const fileRow = (icon, f) => `<button class="fr" data-act="bf-open" data-k="${esc(f.key)}" title="${esc(f.path || f.name)}">${icon}<span class="t ell">${esc(f.name)}</span>${f.own ? '<span class="tagx">only this bee</span>' : ''}<span class="v ell">${f.size ? kb(f.size) : 'empty'}</span></button>`
function treeRows(rel, deep) {
  const list = tree && tree.dirs[rel]
  if (!list) return '<div class="fr dim">Looking…</div>'
  const items = Array.isArray(list) ? list : list.items || list.list || []
  return items.map(x => {
    const p = rel ? `${rel}/${x.name}` : x.name, open = x.dir && tree.open.has(p)
    return `<button class="fr${x.name.startsWith('.') ? ' dot' : ''}" data-act="${x.dir ? 'tree-dir' : 'tree-file'}" data-p="${esc(p)}" style="padding-left:${8 + deep * 14}px">${x.dir ? `<span class="car${open ? ' open' : ''}">${ICON.caret}</span>${ICON.folder}` : `<span class="car"></span>${ICON.doc}`}<span class="t ell">${esc(x.name)}</span></button>${open ? treeRows(p, deep + 1) : ''}`
  }).join('') || `<div class="fr dim" style="padding-left:${30 + deep * 14}px">Empty</div>`
}
function beeFilesHtml(a) {
  if (!BF || BF.id !== a.id) return '<div class="mute pad">Looking…</div>'
  if (fileOpen) return fileHtml(a)
  const icon = { role: ICON.edit }, c = chatById(chatId) || a
  return sec('Who it is', BF.own.map(f => fileRow(icon[f.key] || ICON.brain, f)).join(''))
    + sec('Skills', BF.skills.map(f => fileRow(ICON.sprout, f)).join('') || '<div class="mute">None yet</div>', `<button class="btn sm ghost" data-act="skill-new" data-bee-for="${a.id}">${ICON.plus}New</button>`)
    + sec(c.space ? `Workspace ${esc((spaceById(c.space) || {}).name || '')}` : `Folder ${esc(a.task)}`, (BF.inside.length && !c.space ? BF.inside.map(f => `<button class="fr" data-act="tree-file" data-p="${esc(f.name)}">${ICON.spark}<span class="t ell">${esc(f.name)}</span><span class="tagx">read at the start</span><span class="v">${kb(f.size)}</span></button>`).join('') + '<hr class="fr-hr">' : '') + treeRows('', 0),
      `<button class="btn sm icon ghost" data-act="tree-again" title="Look again">${ICON.refresh}</button><button class="btn sm icon ghost" data-act="tree-finder" title="Show in Finder">${ICON.finder}</button>`)
}
// One of its own files, to read. The Edit button leads to where it is changed
function fileHtml(a) {
  const k = fileOpen, f = [...BF.own, ...BF.skills].find(x => x.key === k)
  if (!f) { fileOpen = null; return beeFilesHtml(a) }
  const skill = k.startsWith('skill:') && G ? G.skills.find(s => s.name === f.name) : null
  const md = k === 'role' ? a.soul || '' : skill ? skill.body : !G ? '' : k === 'hive' ? G.hive : k === a.id ? G.agents[k] || '' : (G.notes || {})[k] || ''
  return `<div class="fv-h"><button class="btn sm icon ghost back" data-act="bf-back" title="Back to the files">${ICON.caret}</button><div class="grow"><b class="ell">${esc(f.name)}</b><div class="sub ell" title="${esc(f.path || '')}">${esc(f.path ? tilde(f.path, S.home) : f.sub)}</div></div><button class="btn sm" data-act="bf-edit" data-k="${esc(k)}">${ICON.edit}${md ? 'Edit' : 'Write'}</button></div>
    ${skill && skill.description ? `<div class="mute fv-d">${esc(skill.description)}</div>` : ''}<div class="fv md">${md ? renderMd(md) : `<span class="faint">${k === 'role' ? 'No role yet' : 'Empty'}</span>`}</div>`
}
// The newest files and links of these bees. The list is the Files page's
function filesSec(ids, n = 5) {
  const all = (OUT.items || []).filter(x => ids.includes(x.bee) && x.type !== 'code')
  if (!all.length) return ''
  return sec('Made lately', all.slice(0, n).map(x => prow(x.kind === 'link' ? ICON.link : x.type === 'doc' ? ICON.doc : ICON.image, esc(x.kind === 'link' ? x.label || x.url.replace(/^https?:\/\//, '') : x.name), agoShort(x.t), `data-act="out-item" data-i="${OUT.items.indexOf(x)}" title="${esc(x.kind === 'link' ? x.url : x.abs)}"`)).join(''), all.length > n ? `<button class="lnk" data-act="files-of" data-id="${ids.length === 1 ? ids[0] : ''}">All ${all.length}</button>` : '')
}

// ───────── Changes: what is not committed in the folder of the chat in front ─────────
let BC = null, bcBusy = false
const bcKey = () => { const c = chatById(chatId) || {}; return [chatId, c.status === 'running' ? 'on' : c.lastRunAt || '', JSON.stringify(c.changes || '')].join() }
async function loadBeeChanges(again) {
  const key = bcKey()
  if (bcBusy || (!again && BC && BC.key === key)) return
  bcBusy = true
  const id = chatId, r = await hive.call('changes', id).catch(() => null)
  bcBusy = false
  if (id !== chatId) return loadBeeChanges()
  BC = { ...(r && !r.error ? r : { repo: false }), id, key, msg: BC && BC.id === id ? BC.msg : '' }
  if (view === 'bee' && beeTab === 'changes' && !$('#bc-msg:focus')) renderBee()
}
function beeChanges() {
  if (!BC || BC.id !== chatId) return '<div class="mute pad">Looking…</div>'
  if (!BC.repo) return '<div class="mute pad">This folder has no history (it is not a git repository), so there is nothing to compare with.</div>'
  const n = BC.files.length, busy = ['running', 'paused'].includes((chatById(chatId) || {}).status)
  return `<div class="bc-b">${ICON.branch}<b class="ell">${esc(BC.branch || 'No commits yet')}</b>${BC.ahead ? `<span class="faint">${BC.ahead} ahead of ${esc(BC.mainBranch)}</span>` : ''}<span class="grow"></span><button class="ib" data-act="bc-again" title="Look again">${ICON.refresh}</button></div>`
    + (n ? `<div class="bc-c"><textarea id="bc-msg" rows="2" placeholder="Message" spellcheck="false">${esc(BC.msg)}</textarea><button class="ib" data-act="bc-write" title="Write the message from the changes">${ICON.spark}</button></div><button class="btn primary bc-go" data-act="bc-commit" ${busy ? 'disabled title="Wait for this round to finish"' : ''}>${ICON.check}Commit</button>`
      + sec('Changes', BC.files.map(f => { const i = f.file.lastIndexOf('/'); return `<button class="fr" data-act="bc-file" data-p="${esc(f.file)}" title="${esc(f.file)}">${ICON.doc}<span class="t ell">${esc(f.file.slice(i + 1))}</span><span class="faint ell">${esc(i > 0 ? f.file.slice(0, i) : '')}</span><span class="grow"></span>${f.binary ? '' : `<span class="cn">${f.add ? `<i>+${f.add}</i> ` : ''}${f.del ? `<u>−${f.del}</u>` : ''}</span>`}<span class="gl g-${esc(f.st || 'M')}">${esc(f.st || 'M')}</span></button>` }).join(''), `<button class="lnk" data-act="bc-all">${BC.origin || BC.isolated ? 'Review, merge, PR' : 'Review all'}</button>`, n)
      : `<div class="mute pad">Nothing changed since the last commit.</div>${BC.ahead || BC.origin ? '<button class="side-new" data-act="bc-all">Merge or open a pull request…</button>' : ''}`)
}
document.addEventListener('input', e => { if (e.target.id === 'bc-msg' && BC) BC.msg = e.target.value })

function beeMemory(a) {
  if (!G) return '<div class="mute pad">Looking…</div>'
  const p = projOf(a), lines = md => (md ? plural(md.split('\n').filter(l => l.trim() && !/^#/.test(l.trim())).length, 'line') : 'empty')
  return sec('What it has learned', memCard(a.id, `<span class="dot" style="background:${esc(a.color)}"></span><b class="round">Its own memory</b>`, G.agents[a.id] || ''))
    + sec('It also starts with', (p ? prow(projTile(p, 22), `Notes for ${esc(p.name)}`, lines((G.notes || {})[p.id]), 'data-act="bee-tab" data-k="project"') : '') + prow(ICON.hive, 'Shared memory', lines(G.hive), 'data-act="mem-hive"'))
    + `<div class="mute pad">${G.memoryInject ? (a.keeper ? 'What you tell it to remember is kept here. What you write here stays.' : 'Dreamer reads its chats overnight and keeps this up to date. What you write here stays.') : 'New sessions are not given memory: switch that on under Memory.'} A change counts from its next session.</div>`
}

// ───────── Skills by who they are for ─────────
const scopeText = s => {
  if (!s.scope) return 'Every bee'
  const n = [...s.scope.projects.map(id => (projById(id) || {}).name), ...s.scope.bees.map(id => (byId(id) || {}).name)].filter(Boolean)
  return n.length ? n.slice(0, 3).join(', ') + (n.length > 3 ? ` +${n.length - 3}` : '') : 'Nobody'
}
function skillRow(a, s) {
  const off = (a.skillsOff || []).includes(s.name)
  return `<div class="sk${off ? ' off' : ''}"><button class="main" data-act="skill-edit" data-n="${esc(s.name)}" title="Open ${esc(s.name)}"><span class="nm ell">${esc(s.name)}</span><span class="ds">${esc(s.description) || 'No description'}</span></button><label class="sw" title="${off ? 'Switched off for' : 'Used by'} ${esc(a.name)}"><input type="checkbox" data-skill-on="${esc(s.name)}" data-bee-id="${a.id}" ${off ? '' : 'checked'}><i></i></label></div>`
}
function beeSkills(a) {
  if (!G) return '<div class="mute pad">Looking…</div>'
  const p = projOf(a), own = G.skills.filter(s => s.scope && s.scope.bees.includes(a.id)), proj = p ? G.skills.filter(s => s.scope && s.scope.projects.includes(p.id) && !own.includes(s)) : [], all = G.skills.filter(s => !s.scope)
  const add = (k, id) => `<button class="btn sm ghost" data-act="skill-new" data-${k}="${id}">${ICON.plus}New</button>`
  return sec(`Only ${esc(a.name)}`, own.map(s => skillRow(a, s)).join('') || `<button class="side-new" data-act="skill-new" data-bee-for="${a.id}">Write a skill only this bee gets…</button>`, own.length ? add('bee-for', a.id) : '')
    + (p && proj.length ? sec(`From the project ${esc(p.name)}`, proj.map(s => skillRow(a, s)).join('')) : '')
    + (all.length ? sec('From the hive', all.map(s => skillRow(a, s)).join(''), `<button class="lnk" data-act="view" data-view="skills">All skills</button>`) : '')
    + (a.engine === 'claude' ? `<div class="mute pad">${a.noSkills ? 'Claude Code\'s own skills are switched off for it.' : 'It also has the skills installed in Claude Code.'} <button class="lnk" data-act="edit" data-id="${a.id}">Change in settings</button></div>` : '')
    + (G.memoryInject ? '' : '<div class="mute pad">New sessions are not given skills: switch that on under Memory.</div>')
}
// In the skill editor: every bee, or the ones ticked
function scopeForm(scope) {
  const on = new Set(scope ? [...scope.bees, ...scope.projects] : []), box = (id, icon, name, kind) => `<label class="g-row"><input type="checkbox" data-scope="${kind}" value="${id}" ${on.has(id) ? 'checked' : ''}>${icon}<span class="grow ell">${esc(name)}</span></label>`
  return `<div class="field" id="scope"><div class="lab">Who gets it</div><div class="seg"><button type="button" class="${scope ? '' : 'on'}" data-act="scope-all">Every bee</button><button type="button" class="${scope ? 'on' : ''}" data-act="scope-some">Only some</button></div>
    <div class="scope-list" ${scope ? '' : 'hidden'}>${S.projects.length ? `<div><div class="lab">Projects</div>${S.projects.map(p => box(p.id, projTile(p, 22), p.name, 'projects')).join('')}</div>` : ''}<div><div class="lab">Bees</div>${S.agents.map(a => box(a.id, `<span class="dot" style="background:${esc(a.color)}"></span>`, a.name, 'bees')).join('')}</div></div></div>`
}
function readScope() {
  if ($('#scope .scope-list').hidden) return null
  const got = k => [...document.querySelectorAll(`#scope input[data-scope="${k}"]:checked`)].map(i => i.value)
  return { bees: got('bees'), projects: got('projects') }
}

// ───────── A project: a tab beside the chat, and a page of its own ─────────
const projNotes = p => sec('Notes', G ? memCard(p.id, '<b class="round">Every bee here gets these</b>', (G.notes || {})[p.id] || '', 'How the project is built, what to watch out for, what is off limits. Every bee that works here starts with it.') : '')
const projSkills = p => sec('Skills', (G ? G.skills.filter(s => s.scope && s.scope.projects.includes(p.id)) : []).map(s => `<div class="sk"><button class="main" data-act="skill-edit" data-n="${esc(s.name)}"><span class="nm ell">${esc(s.name)}</span><span class="ds">${esc(s.description) || 'No description'}</span></button></div>`).join('') + `<button class="side-new" data-act="skill-new" data-project-for="${p.id}">Write a skill for the bees of this project…</button>`)
function beeProject(a) {
  const p = projOf(a)
  if (!p) return `<div class="mute pad">${esc(a.name)} works in a folder of its own, ${esc(tilde(a.workspace, S.home))}. Link it to a project to work on that instead.</div>${Team.inTeam(S.agents, a.id) ? '' : sec('', `<button class="side-new" data-act="bee-link" data-id="${a.id}">Link to a project…</button>`)}`
  const bees = beesIn(p)
  return `<div class="pj">${projTile(p, 36)}<div class="grow"><b class="round ell">${esc(p.name)}</b><div class="sub ell" title="${esc(p.path)}">${esc(tilde(p.path, S.home))}</div></div><button class="btn sm icon ghost" data-act="project-more" data-id="${p.id}" title="More">${ICON.more}</button></div>`
    + spacesHtml(p)
    + sec('Bees', bees.map(b => prow(statusOf(b) === 'running' ? '<span class="spin"></span>' : beeFace(b, 22), esc(b.name), b.id === a.id ? 'this one' : esc(STATUS[b.status] || b.status), `data-act="chat" data-id="${b.id}"`)).join('') + (S.agents.length < S.max ? `<button class="side-new" data-act="project-hatch" data-id="${p.id}">New bee in this folder…</button>` : ''))
    + projNotes(p) + projSkills(p) + filesSec(bees.map(b => b.id), 8)
}
// Picking a project goes to work in it: the chat of the bee that was busy there last, with the project beside it. Only a folder without bees shows its page
function projectChat(id) {
  const p = projById(id)
  if (!p) return toast('No longer exists')
  const b = beesIn(p).sort((x, y) => lastAt(y) - lastAt(x))[0]
  if (!b) return openProject(id)
  beeTab = 'project'; beeFrom = 'project'; panelOpen = true
  openLast(b.id)
}
function openProject(id) { if (!projById(id)) return toast('No longer exists'); if (memEdit && memEdit !== id) memEdit = null; projId = id; show('project') }
function renderProject() {
  if (view !== 'project') return
  const p = projById(projId), el = $('#v-project')
  if (!p) return show('hive')
  if (memEdit === p.id && $('#v-project #mem-text')) return
  const bees = beesIn(p), ids = bees.map(b => b.id), rooms = R.rooms.filter(r => !queens(r) && r.members.some(id => ids.includes(id)))
  const run = bees.filter(b => b.status === 'running').length
  const cols = Math.max(1, Math.floor((el.clientWidth - 72 + GAP) / (300 + GAP))), colW = (el.clientWidth - 72 - (cols - 1) * GAP) / cols, done = new Set()
  let cards = ''
  for (const b of bees) { if (done.has(b.id)) continue; const team = Team.teamOf(S.agents, b.id); team.forEach(m => done.add(m.id)); cards += team.length > 1 ? teamHtml(team, cols, colW) : cardHtml(b) }
  setHtml(el, `<div class="page-head">${projTile(p, 44)}<div class="grow"><h1 class="round">${esc(p.name)}</h1><div class="sub">${esc(tilde(p.path, S.home))} · ${plural(bees.length, 'bee')}${run ? ` · ${run} working` : ''}</div></div>
      <button class="btn" data-act="project-reveal" data-id="${p.id}">${ICON.finder}Finder</button><button class="btn icon" data-act="project-more" data-id="${p.id}" title="More">${ICON.more}</button><button class="btn primary" data-act="project-hatch" data-id="${p.id}">${ICON.plus}New bee here</button></div>
    <h2 class="ph2 round">Bees</h2><div class="grid">${cards}${S.agents.length < S.max ? `<button class="empty-slot" data-act="project-hatch" data-id="${p.id}">${ICON.plus}<span>${bees.length ? 'Another bee in this folder' : 'The first bee for this folder'}</span></button>` : ''}</div>
    ${spacesHtml(p, true)}
    <div class="pcols"><div>${projNotes(p)}</div>
      <div>${projSkills(p)}
      ${rooms.length ? sec('Groups', rooms.map(r => prow(`<span class="ric">${roomIcon(r, 20)}</span>`, esc(r.name), plural(roomBees(r).length, 'bee'), `data-act="room-main" data-id="${r.id}"`)).join('')) : ''}${filesSec(ids, 8)}</div></div>`)
}
function projectMenu(e, id) {
  const p = projById(id)
  if (!p) return
  showCtx(e, [
    beesIn(p).length && { label: 'Open the chat', icon: ICON.chat, run: () => projectChat(id) },
    { label: 'Overview', icon: ICON.folder, run: () => openProject(id) },
    { label: 'New bee here…', icon: ICON.plus, run: () => openHatch({ workspace: p.path }) },
    { label: 'New workspace…', icon: ICON.branch, run: () => openSpace({ project: id }) },
    { label: 'Setup command…', icon: ICON.terminal, run: () => openSetup(id) },
    { label: 'Rename', icon: ICON.edit, run: () => { projRen = id; renderProjects(); const i = $('#proj-rename'); if (i) { i.focus(); i.select() } } },
    { label: 'Show in Finder', icon: ICON.finder, run: () => call('projectReveal', id) },
    ...(beesIn(p).length ? [] : ['-', { label: 'Remove from the list', icon: ICON.trash, danger: true, run: async () => { if (confirm(`Remove ${p.name} from the list? Its notes go too; the folder is untouched.`)) await call('projectRemove', id) } }]),
  ])
}
const spaceById = id => (S.spaces || []).find(x => x.id === id)
const spacesOf = p => (S.spaces || []).filter(x => x.project === p.id)
const spaceChats = x => (S.chats || []).filter(c => c.space === x.id).sort((p, q) => chatAt(q) - chatAt(p))
// In the project's page and tab: its workspaces
function spacesHtml(p, page) {
  const list = spacesOf(p), rows = list.map(x => `<div class="ws-card" data-space="${x.id}"><button class="main" data-act="space-open" data-id="${x.id}">${ICON.branch}<span class="grow"><b class="ell">${esc(x.name)}</b><span class="sub ell">${esc(x.branch)}${x.link ? ` · ${x.link.kind === 'pr' ? 'PR' : 'issue'} #${x.link.number}` : ''}</span></span></button><span class="ags">${spaceChats(x).slice(0, 5).map(c => agentChip(c, 24)).join('')}</span><button class="btn sm icon ghost" data-act="space-more" data-id="${x.id}" title="More">${ICON.more}</button></div>`).join('')
  const add = `<button class="btn sm ghost" data-act="space-new" data-id="${p.id}">${ICON.plus}New</button>`, none = `<button class="side-new" data-act="space-new" data-id="${p.id}">Work on something beside the main folder, on a branch of its own…</button>`
  return sec('Workspaces', rows || none, list.length ? add : '')
}
function spaceMenu(e, id) {
  const x = spaceById(id), p = x && projById(x.project)
  if (!p) return
  const used = new Set(spaceChats(x).map(c => c.bee)), more = [...beesIn(p), ...S.agents.filter(a => !beesIn(p).includes(a))].filter(a => !used.has(a.id)).slice(0, 6), at = spaceChats(x)[0]
  showCtx(e, [
    at && { label: 'Open', icon: ICON.chat, run: () => openBee(at.id) },
    at && { label: 'Changes and pull request', icon: ICON.pr, run: () => openBee(at.id, { tab: 'changes' }) },
    x.link && x.link.url && { label: `Open #${x.link.number} on GitHub`, icon: ICON.link, run: () => call('openLink', x.link.url) },
    more.length && { head: 'Another bee works in it too' }, ...more.map(a => ({ label: a.name, icon: beeFace(a, 18), run: async () => { const r = await call('spaceChat', id, a.id); if (r) openBee(r.id) } })), more.length && '-',
    { label: 'Rename…', icon: ICON.edit, run: async () => { const r = await askText('Rename the workspace', x.name, 60); if (r) call('spaceRename', id, r) } },
    { label: 'Remove…', icon: ICON.trash, danger: true, run: async () => {
      const i = await call('spaceInfo', id)
      if (i && confirm(`Remove the workspace ${x.name}?\n\nIts folder goes; the branch ${x.branch} and the chats are kept.${i.dirty ? '\n\nIt has changes that were never committed. They are LOST.' : ''}${i.ahead ? `\n${i.ahead} commit${i.ahead === 1 ? '' : 's'} on the branch ${i.ahead === 1 ? 'is' : 'are'} not merged yet.` : ''}`) && await call('spaceRemove', id)) toast('Removed')
    } },
  ])
}
document.addEventListener('keydown', e => {
  if (e.target.id === 'soul-text') { if (e.metaKey && e.key === 'Enter') { e.preventDefault(); BEE_ACT['soul-save']() } if (e.key === 'Escape') { soulEdit = null; $('#bee-body')._h = ''; renderBee() } }          // Esc puts it away, and what was typed is there the next time
})
document.addEventListener('change', async e => {
  const t = e.target
  if (t.dataset.look || t.dataset.lookEvery) { const id = t.dataset.look || t.dataset.lookEvery, l = (byId(id) || {}).look || {}; await call('lookSet', id, { on: t.dataset.look ? t.checked : !!l.on, every: t.dataset.lookEvery ? +t.value : l.every }) }
  if (t.dataset.skillOn && !(await call('skillOff', t.dataset.beeId, t.dataset.skillOn, !t.checked))) t.checked = !t.checked
})

const BEE_ACT = {
  'web-open': el => { beeTab = 'browser'; panelOpen = true; openBee(el.dataset.id) },
  'bee-tab': el => { beeTab = el.dataset.k; soulEdit = null; memEdit = null; try { localStorage.setItem('bee-tab', beeTab) } catch {} renderBee() },
  'bee-panel': () => togglePanel(),
  'bf-open': el => { fileOpen = el.dataset.k; renderBee(); $('#bee-body').scrollTop = 0 },
  'bf-back': () => { fileOpen = null; renderBee() },
  'bf-edit': el => {
    const k = el.dataset.k
    if (k.startsWith('skill:')) { skillEdit = k.slice(6); return openSkillEditor() }
    fileOpen = null
    if (k === 'role') { beeTab = 'home'; renderBee(); return BEE_ACT['soul-edit']() }
    if (k === 'hive') { memEdit = 'hive'; show('memory'); memEdit = 'hive'; return renderGarden() }
    beeTab = k === beeId ? 'memory' : 'project'; renderBee(); memEdit = k; renderGarden(); if ($('#mem-text')) $('#mem-text').focus()
  },
  'tree-dir': async el => {
    const p = el.dataset.p
    if (tree.open.has(p)) tree.open.delete(p)
    else { tree.open.add(p); if (!tree.dirs[p]) { const r = await hive.call('ls', chatId, p); if (tree) tree.dirs[p] = r && !r.error ? r : [] } }
    const b = $('#bee-body'), at = b.scrollTop; renderBee(); b.scrollTop = at
  },
  'tree-file': el => showFrame(chatId, { tab: 'files', file: el.dataset.p }),
  'tree-again': () => { tree = null; loadBeeFiles() },
  'tree-finder': () => call('reveal', chatId),
  'ps-fold': el => { const k = el.dataset.k; shutSecs.has(k) ? shutSecs.delete(k) : shutSecs.add(k); keep('ps-shut', [...shutSecs]); renderBee() },
  'bc-again': () => loadBeeChanges(true),
  'bc-all': () => showFrame(chatId, { tab: 'changes' }),
  'bc-file': el => showFrame(chatId, { tab: 'changes', diff: el.dataset.p }),
  'bc-write': async el => { el.disabled = true; const r = await call('commitText', chatId); el.disabled = false; if (r && r.text && BC) { BC.msg = r.text; if ($('#bc-msg')) $('#bc-msg').value = r.text } },
  'bc-commit': async el => {
    const m = ($('#bc-msg').value || '').trim()
    if (!m) return $('#bc-msg').focus()
    el.disabled = true
    if (await call('commit', chatId, m)) { toast('Committed'); BC.msg = '' }
    if (document.activeElement) document.activeElement.blur()
    loadBeeChanges(true)
  },
  split: () => { if (splitId) { splitId = ''; laySplit(); tellView(); return renderBee() } const other = beeTabs.filter(x => x !== chatId && chatById(x)).pop(); if (other) splitWith(other); else toast('Open a second chat first') },
  'split-close': () => { splitId = ''; laySplit(); renderBee(); tellView() },
  'split-swap': () => { const a = chatId, b = splitId; splitId = ''; openBee(b); splitWith(a) },
  'chat-new': el => newChat(el.dataset.id),
  older: el => { olderOpen.has(el.dataset.id) ? olderOpen.delete(el.dataset.id) : olderOpen.add(el.dataset.id); renderChats() },
  answer: el => { const c = chatById(el.dataset.bee), q = c && (c.asks || []).find(x => x.id === el.dataset.id); if (q) call('answer', c.id, q.id, q.options[+el.dataset.i]) },
  'space-open': el => { const x = spaceById(el.dataset.id), c = x && spaceChats(x)[0]; if (c) { beeFrom = 'project'; openBee(c.id) } else if (x) spaceMenu({ clientX: el.getBoundingClientRect().left + 20, clientY: el.getBoundingClientRect().bottom, preventDefault() {} }, x.id) },
  'space-more': el => { const r = el.getBoundingClientRect(); spaceMenu({ clientX: r.right - 190, clientY: r.bottom + 4, preventDefault() {} }, el.dataset.id) },
  'space-new': el => openSpace({ project: el.dataset.id }),
  'project-page': el => openProject(el.dataset.id),
  'project-add': el => { const r = el.getBoundingClientRect(), p = projById(el.dataset.id); showCtx({ clientX: r.left - 160, clientY: r.bottom + 4, preventDefault() {} }, [{ label: 'New workspace on a branch…', icon: ICON.branch, run: () => openSpace({ project: p.id }) }, { label: 'From a GitHub issue or PR…', icon: ICON.pr, run: () => { GH.project = p.id; taskTab = 'issue'; show('tasks') } }, { label: 'New bee here…', icon: ICON.plus, run: () => openHatch({ workspace: p.path }) }]) },
  'soul-edit': () => { soulEdit = unsaved('soul:' + beeId, (byId(beeId) || {}).soul || ''); setHtml($('#bee-body'), ''); $('#bee-body')._h = ''; $('#bee-body').innerHTML = soulHtml(byId(beeId)); $('#soul-text').focus() },
  'soul-save': async () => { const v = $('#soul-text').value; if (await call('setSoul', beeId, v)) { const a = byId(beeId); if (a) a.soul = v.trim(); dropText('soul:' + beeId); soulEdit = null; toast('Saved'); renderBee() } },
  'soul-cancel': () => { dropText('soul:' + beeId); soulEdit = null; $('#bee-body')._h = ''; renderBee() },
  'scope-all': () => { $('#scope .scope-list').hidden = true; $('#scope [data-act="scope-all"]').classList.add('on'); $('#scope [data-act="scope-some"]').classList.remove('on') },
  'scope-some': () => { $('#scope .scope-list').hidden = false; $('#scope [data-act="scope-some"]').classList.add('on'); $('#scope [data-act="scope-all"]').classList.remove('on') },
  project: el => projectChat(el.dataset.id),
  'tab-go': el => openBee(el.dataset.id),
  'tab-close': el => closeTab(el.dataset.id),
  'tab-new': el => {
    const r = el.getBoundingClientRect(), here = byId(beeId), more = S.agents.filter(a => a.id !== beeId).sort((x, y) => lastAt(y) - lastAt(x)).slice(0, 14)
    const others = S.engines.filter(e => e.installed && !e.custom && e.template === null && here && e.id !== here.engine), on = e => engineIcon(e, 15)
    showCtx({ clientX: r.left, clientY: r.bottom + 4, preventDefault() {} }, [
      here && { label: `New chat with ${here.name}`, icon: ICON.chat, run: () => newChat(here.id) }, others.length && { head: 'New chat on' }, ...others.map(e => ({ label: e.label, icon: on(e), run: () => newChat(here.id, e.id) })), '-',
      here && !here.keeper && { label: 'Terminal', icon: ICON.terminal, run: () => openBee(chatId, { term: 'shell' }) }, here && !eng(here.engine).away && { label: 'Web page', icon: ICON.globe, run: () => { beeTab = 'browser'; panelOpen = true; openBee(chatId) } },
      here && !here.keeper && { label: 'New file', icon: ICON.newFile, run: () => openBee(chatId, { make: 'file' }) },
      here && !here.keeper && eng('claude').installed && { label: 'Claude Agent Teams, in a terminal', icon: on(eng('claude')), run: () => openBee(chatId, { term: 'teams' }) }, '-',
      more.length && { label: 'Open another bee', icon: ICON.hive, sub: more.map(a => ({ label: a.name, icon: beeFace(a, 18), run: () => { beeFrom = ''; openLast(a.id) } })) }, { label: 'Hatch a bee…', icon: ICON.plus, run: () => openHatch({}) }, { label: 'New group…', icon: ICON.users, run: () => openGroup() }])
  },
  'project-new': async () => { const p = await call('pickFolder'); if (typeof p !== 'string' || !p) return; const r = await call('projectAdd', p); if (r) openProject(r.id) },
  'project-hatch': el => { const p = projById(el.dataset.id); if (p) openHatch({ workspace: p.path }) },
  'project-reveal': el => call('projectReveal', el.dataset.id),
  'project-more': el => { const r = el.getBoundingClientRect(); projectMenu({ clientX: r.right - 190, clientY: r.bottom + 4, preventDefault() {} }, el.dataset.id) },
  'out-item': el => { const x = OUT.items[+el.dataset.i]; if (x) x.kind === 'link' ? call('openLink', x.url) : call('openOutput', x.bee, x.abs, 'open') },
  'files-of': el => { OUT.bee = el.dataset.id; show('files') },
}

// ───────── Dragging the edges ─────────
// The sidebar and the panel keep the width they are dragged to
function dragWidth(grip, key, from, lo, hi, on = () => true) {
  const set = w => document.documentElement.style.setProperty('--' + key, Math.round(Math.max(lo, Math.min(hi, w))) + 'px')
  try { const w = +localStorage.getItem(key); if (w) set(w) } catch {}
  grip.addEventListener('pointerdown', e => { if (!on()) return; grip.setPointerCapture(e.pointerId); e.preventDefault() })
  grip.addEventListener('pointermove', e => { if (on() && grip.hasPointerCapture(e.pointerId)) set(from(e.clientX)) })
  grip.addEventListener('lostpointercapture', () => { if (!on()) return; try { localStorage.setItem(key, parseInt(getComputedStyle(document.documentElement).getPropertyValue('--' + key))) } catch {} window.dispatchEvent(new Event('resize')) })
}
