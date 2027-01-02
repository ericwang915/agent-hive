// Main window: a bee's page (its chat, and beside it Home, Memory and Skills) and a project's page. Loaded before app.js, which owns the state
'use strict'
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms) } }
// beeId is the bee whose page is open (the panel is about it), chatId the chat in front: the bee's own id for its Home Chat, else one of its other chats
let beeId = '', chatId = '', splitId = '', beeFrom = '', beeTabs = [], beeTab = 'home', projId = '', panelOpen = true
try { panelOpen = localStorage.getItem('bee-panel') !== '0'; beeTab = localStorage.getItem('bee-tab') || 'home'; beeTabs = JSON.parse(localStorage.getItem('bee-tabs') || '[]') } catch {}
const PROJECT_KEY = /^p[0-9a-f]{12}$/
const projById = id => (S.projects || []).find(p => p.id === id)
const projOf = a => (S.projects || []).find(p => p.path === a.workspace)
// A chat in a workspace is about the project of that workspace, whatever its bee works on otherwise
const projHere = a => { const c = chatById(chatId), sp = c && c.space && (c.bee || c.id) === a.id && spaceById(c.space); return (sp && projById(sp.project)) || projOf(a) }
const beesIn = p => S.agents.filter(a => a.workspace === p.path)
const chatById = id => byId(id) || (S.chats || []).find(c => c.id === id)
const chatsOf = a => (S.chats || []).filter(c => c.bee === a.id)
const allOf = a => [a, ...chatsOf(a)]
const beeOfChat = c => (c.bee ? byId(c.bee) : c)
// The chats of a project that belong to no bee hang on a record of the project (plain)
const hostOf = p => S.hosts.find(x => x.plain === p.id)
const talksOf = p => { const h = hostOf(p); return h ? chatsOf(h).filter(c => !c.space).sort((x, y) => chatAt(y) - chatAt(x)) : [] }
const newChatOf = b => (b.plain ? `New chat in ${b.name}` : `New chat with ${b.name}`)
// The CLIs a new chat can run on beside the usual one
const otherClis = (now, run) => S.engines.filter(e => e.installed && !e.custom && e.template === null && e.id !== now).map(e => ({ label: e.label, icon: engineIcon(e, 15), run: () => run(e.id) }))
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
const later = o => ({ text: o.text, term: o.term, make: o.make, own: o.own, scope: o.scope, pr: o.pr, at: o.at, moved: o.moved, line: o.line })          // what the address of the frame has no room for
function showFrame(id, o) {
  const box = $('#bee-chat'), say = m => (f._up ? f.contentWindow.postMessage({ hive: 'show', ...m }, '*') : (f._say = [...(f._say || []), m]))          // one that is still loading hears it when it is up
  let f = frames.get(id)
  if (f) { frames.delete(id); say({ focus: true, tab: o.tab, find: o.find, file: o.file, diff: o.diff, ...later(o) }) }
  else {
    f = document.createElement('iframe')
    const q = new URLSearchParams({ id, embed: '1' })
    for (const k of ['tab', 'find', 'file', 'diff']) if (o[k] && !(k === 'tab' && o.own)) q.set(k, o[k])
    if (Object.values(later(o)).some(x => x !== undefined)) say(later(o))
    f.src = 'chat.html?' + q
    box.appendChild(f)
  }
  frames.set(id, f)
  for (const k of [...frames.keys()]) if (frames.size > FRAMES && k !== chatId && k !== splitId) dropFrame(k)
  laySplit()
}
// Which chats are in front of the user, for the app: what is said in them is read, and sends no notification
const tellView = () => { const up = view === 'bee' && !(R.open && R.wide); hive.call('viewing', up ? chatId : '', up ? splitId : '', R.open ? R.cur : '') }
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
    { label: newChatOf(here), icon: ICON.plus, run: async () => { const c = await call('chatNew', beeId, {}); if (c && c.id) { beeTabs.push(c.id); splitWith(c.id) } } },
    more.length && { head: 'Open beside this one' }, ...more.map(c => ({ label: chatName(c) === 'Home' ? c.name : chatName(c), icon: beeFace(c, 16), run: () => splitWith(c.id) })),
  ])
}
// With the Changes tab open beside it, a chat's own page of changes leaves the commit message to the panel
function tellBeside() { for (const [k, f] of frames) { const on = k === chatId && beeTab === 'changes' && panelOn(); if (f._up && !!f._beside !== on) { f._beside = on; f.contentWindow.postMessage({ hive: 'show', beside: on }, '*') } } }
const fileAt = new Map()          // the file each chat has open, to mark it in the list
function dropFrame(id) { const f = frames.get(id); if (f) { frames.delete(id); fileAt.delete(id); f.remove() } }
const reloadFrames = () => { const id = chatId, two = splitId; for (const k of [...frames.keys()]) dropFrame(k); if (view === 'bee' && chatById(id)) { showFrame(id, {}); if (two) { splitId = two; showFrame(two, {}) } } }
window.addEventListener('message', e => {
  const d = e.data || {}, from = [...frames].find(([, f]) => e.source === f.contentWindow)
  if (!from) return
  if (d.hive === 'open' && chatById(String(d.id))) openBee(String(d.id), { text: typeof d.text === 'string' ? d.text.slice(0, 200000) : '' })
  if (d.hive === 'up') { const f = from[1]; f._up = true; for (const m of f._say || []) f.contentWindow.postMessage({ hive: 'show', ...m }, '*'); delete f._say; f._beside = false; tellBeside() }
  if (d.hive === 'panel') togglePanel()
  if (d.hive === 'skill' && G && G.skills.some(s => s.name === d.name)) { skillEdit = d.name; openSkillEditor() }
  if (d.hive === 'file') { fileAt.set(from[0], d.own ? 'own:' + d.own : String(d.rel || '')); if (view === 'bee' && beeTab === 'files' && from[0] === chatId) renderBee() }
  if (d.hive === 'saved' && view === 'bee' && ['files', 'changes'].includes(beeTab) && from[0] === chatId) loadBeeChanges(true)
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
let tabWas = ''
function openBee(id, o = {}) {
  const c = chatById(id), bee = c && beeOfChat(c)
  if (!bee && (o.tries || 0) < 30) return void setTimeout(() => openBee(id, { ...o, tries: (o.tries || 0) + 1 }), 50)          // just made: the news of it is on its way
  if (!bee) return toast('No longer exists')
  if (c.plain && !c.bee) { const l = chatsOf(c).sort((x, y) => chatAt(y) - chatAt(x))[0]; return l ? openBee(l.id, o) : openProject(c.plain) }
  if (beeId !== bee.id) { if (memEdit === beeId) memEdit = null }
  if (chatId !== id) { FS = null; if (beeTab === 'project' && beeFrom !== 'project' && !bee.plain) beeTab = 'files' }          // a bee from the list shows its own folder; the project is for who comes from the projects
  // who looks after the hive opens on what it is for, and a project's chat on the project; the tab that was open before is there again with the next bee
  if (beeId !== bee.id) { const own = b => !!b && !!(b.staff || b.plain); if (own(bee) && !own(byId(beeId))) { tabWas = beeTab; beeTab = tabsOf(bee)[0] } else if (!own(bee) && tabWas) { beeTab = tabWas; tabWas = '' } }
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
// ⌘1 to ⌘9 and the search go to the chat of a bee that was open last; a click in the sidebar to its Home Chat
const beeLast = {}
const openLast = id => openBee(beeLast[id] && chatById(beeLast[id]) ? beeLast[id] : id)
const newTalk = async (project, engine) => { const r = await call('projectTalk', project, { engine }); if (r) { beeFrom = 'project'; openBee(r.id) } }          // a chat in a project, without a bee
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
const waitingNow = () => [...everyBee(), ...S.chats].filter(chatWaits).sort((x, y) => chatAt(x) - chatAt(y))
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
  if (!tabsOf(a).includes(beeTab)) beeTab = a.staff || a.plain ? tabsOf(a)[0] : beeTab === 'project' ? 'files' : 'home'
  laySplit()
  renderStrip()
  $('#bee-panel').hidden = !panelOn()
  tellBeside()
  $('#bee-panel').classList.toggle('web', beeTab === 'browser' && Web.has(chatId))
  if (!panelOn() || (memEdit && $('#bee-body #mem-text')) || $('#bee-body :is(#task-new, #bc-msg, #bc-q, #bf-q, [data-night]):focus')) return renderBeeHead(a)      // text being written is left alone
  renderBeeHead(a)
  if (beeTab === 'files') loadBeeFiles()
  if (beeTab === 'changes' || beeTab === 'files') loadBeeChanges()
  setHtml($('#bee-body'), beeTab === 'files' ? beeFilesHtml(a) : beeTab === 'changes' ? beeChanges() : beeTab === 'browser' ? '<div id="web"></div>' : beeTab === 'memory' ? beeMemory(a) : beeTab === 'skills' ? beeSkills(a) : beeTab === 'wiki' ? beeWiki(a) : beeTab === 'project' ? beeProject(a) : a.staff ? courtHome(a) : beeHome(a))
  if (beeTab === 'browser') Web.draw(chatId)
}
const PTABS = [['home', 'Home', 'house'], ['files', 'Files', 'files'], ['changes', 'Changes', 'branch'], ['browser', 'Browser', 'globe'], ['memory', 'Memory', 'brain'], ['skills', 'Skills', 'blocks'], ['wiki', 'Wiki', 'book'], ['project', 'Project', 'folder']]
// Who looks after the hive has no folder to work in, and no skills of its own. Project is there for a bee that works in one
const tabsOf = a => (a.keeper ? ['home', 'browser', 'memory', 'wiki'] : a.staff ? ['home', 'memory'] : a.plain ? ['project', 'files', 'changes', 'browser'] : PTABS.map(t => t[0]).filter(k => k !== 'project' || projHere(a)))
function renderBeeHead(a) {
  const own = G ? G.skills.filter(s => s.scope && s.scope.bees.includes(a.id)).length : 0, need = waitsOf(a).length, now = statusOf(a)
  const c = chatById(chatId) || a, n0 = { home: need, changes: (c.changes || {}).files || 0, browser: c.hand ? 1 : 0, skills: own }, on = tabsOf(a)
  setHtml($('#bee-tabs'), on.map(k => PTABS.find(t => t[0] === k)).map(([k, l, i]) => { const n = n0[k] || 0, hot = k === 'home' || k === 'browser'; return `<button class="pt${beeTab === k ? ' on' : ''}" data-act="bee-tab" data-k="${k}" title="${l}">${ICON[i]}${beeTab === k ? `<span class="lb">${l}</span>` : ''}${n && (beeTab === k || hot || k === 'changes') ? `<span class="n${hot ? ' hot' : ''}">${n}</span>` : ''}</button>` }).join('') + `<span class="grow"></span><button class="ib" data-act="bee-panel" title="Hide this panel">${ICON.dock}</button>`)
  $('#bee-top').hidden = beeTab !== 'home'          // these have a heading of their own
  const n = busyOf(a).length, line = need ? 'Needs you' : now === 'running' ? (n > 1 ? `Working in ${n} chats` : 'Working') : STATUS[a.status] || a.status
  setHtml($('#bee-top'), `<button class="face-b" data-act="bee-look" data-id="${a.bee || a.id}" title="Change how it looks">${pic(a, need ? 'ask' : now === 'running' ? 'run' : a.status === 'error' ? 'err' : '', 36)}</button><div class="grow"><div class="nmrow"><b class="ell">${esc(a.name)}</b>${rankChip(a)}</div><div class="sub ell">${esc(line)} · ${esc(subline(a))}</div></div>${mainBtn(a, true)}${iconBtns(a)}`)
}
// A part of the panel. Its heading folds it, and it stays folded
const shutSecs = new Set(saved('ps-shut', []))
const sec = (title, body, extra = '', n = 0) => { const k = title.replace(/<span class="cnt">.*?<\/span>/g, '').replace(/<[^>]*>/g, '').trim(), shut = shutSecs.has(k); return `<div class="ps${shut ? ' shut' : ''}"><div class="ps-h"><button class="fold" data-act="ps-fold" data-k="${k}"><span class="ell">${title}</span>${shut && n ? `<span class="cnt">${n}</span>` : ''}${ICON.caret}</button>${shut ? '' : extra}</div>${shut ? '' : body}</div>` }
const prow = (icon, title, value, attrs = '') => `<${attrs ? 'button' : 'div'} class="pr" ${attrs}>${icon}<span class="t ell">${title}</span><span class="v ell">${value}</span></${attrs ? 'button' : 'div'}>`

// Who it is, in its own words: the first lines of SOUL.md, which opens in the editor
const soulHtml = a => `<button class="soul${a.soul ? '' : ' none'}" data-act="own-open" data-k="role" title="SOUL.md: who it is and what it does">${a.soul ? `<span>${esc(a.soul.replace(/^#+\s*/gm, '').trim())}</span>` : `${ICON.edit}<span>Write who it is and what it does</span>`}</button>`
const askCard = c => (c.approvals || []).map(x => `<div class="ask-card"><div class="ttl">${esc(c.name)} wants to use ${esc(x.tool)}${x.desc ? ` <span>· ${esc(x.desc)}</span>` : ''}</div><pre>${esc(x.input)}</pre><div class="acts"><button class="btn sm primary" data-act="room-approve" data-bee="${c.id}" data-id="${x.id}" data-ok="1">Allow</button><button class="btn sm" data-act="room-approve" data-bee="${c.id}" data-id="${x.id}" data-ok="1" data-always="1">Always</button><button class="btn sm danger" data-act="room-approve" data-bee="${c.id}" data-id="${x.id}">Deny</button>${c.bee ? `<span class="grow"></span><button class="lnk ell" data-act="chat" data-id="${c.id}">${esc(chatName(c))}</button>` : ''}</div></div>`).join('')
  + (c.hand ? `<div class="ask-card"><div class="ttl">${esc(c.name)} hands you its browser</div><div class="q">${esc(c.hand)}</div><div class="acts"><button class="btn sm primary" data-act="web-open" data-id="${c.id}">Open the browser</button></div></div>` : '')
  + (c.asks || []).map(q => `<div class="ask-card"><div class="ttl">${esc(c.name)} asks</div><div class="q">${esc(q.question)}</div><div class="acts">${q.many ? '' : q.options.map((o, i) => `<button class="btn sm" data-act="answer" data-bee="${c.id}" data-id="${q.id}" data-i="${i}">${esc(o)}</button>`).join('')}<button class="btn sm ${q.options.length && !q.many ? 'ghost' : 'primary'}" data-act="chat" data-id="${c.id}">Answer in the chat</button></div></div>`).join('')
const whatNow = c => String((c.tail || []).filter(Boolean).pop() || 'Working…').replace(/^[●>]\s*/, '')
// Looking around is a row like the automations; the row opens its settings
function lookRow(a) {
  const l = a.look || {}, on = l.on, run = chatsOf(a).some(c => c.kind === 'look' && c.status === 'running')
  if (!eng(a.engine).reads) return ''
  return `<div class="pr act${on ? '' : ' off'}">${run ? '<span class="spin"></span>' : ICON.eye}<button class="t ell" data-act="look-menu" data-id="${a.id}" title="Reads its folder now and then and suggests what to do. Changes nothing">Look around for ideas</button><span class="v">${run ? 'looking…' : on ? `every ${l.every || 12} h` : 'off'}</span>${run ? '' : `<button class="lnk hv" data-act="look" data-id="${a.id}">Look now</button>`}</div>`
}
function beeHome(a) {
  const p = projOf(a), waits = waitsOf(a), run = busyOf(a), q = allOf(a).flatMap(c => (c.queue || []).map(x => [c, x])), out = [soulHtml(a)]
  const far = waits.filter(c => c.id !== chatId && c.id !== splitId)          // the chat in front shows its own
  if (far.length) out.push(sec('Needs you', far.map(askCard).join('')))
  const lim = allOf(a).filter(c => c.limit && c.limit.until)
  if (run.length || q.length || lim.length) out.push(sec('In progress', run.map(c => prow('<span class="spin"></span>', esc(whatNow(c)), esc(chatName(c)), `data-act="chat" data-id="${c.id}"`)).join('') + lim.map(c => prow(ICON.clock, 'Usage limit reached', c.limit.auto ? `goes on ${esc(midText(new Date(c.limit.until)))}` : 'waits for you', `data-act="chat" data-id="${c.id}"`)).join('') + q.map(([c, x]) => prow(ICON.clock, esc(String(x.show || x.prompt || '').split('\n')[0]), 'queued', `data-act="chat" data-id="${c.id}"`)).join('')))
  const tasks = (S.tasks || []).filter(t => t.bee === a.id && t.status !== 'done')
  out.push(sec('Tasks', tasks.map(t => taskRow(t, true)).join('') + `<label class="pr add">${ICON.plus}<input type="text" id="task-new" data-bee="${a.id}" maxlength="300" placeholder="Add a task" spellcheck="false"></label>`, tasks.length ? `<button class="lnk" data-act="view" data-view="tasks">All tasks</button>` : ''))
  const ideas = ideasOf(a.id)
  if (ideas.length) out.push(sec('Ideas', ideas.map(ideaRow).join('')))
  const ups = upNames(a), downs = Team.downOf(S.agents, a.id), autos = (S.autos || []).filter(x => x.bee === a.id)
  const auto = (scheduled(a) ? prow(ICON.clock, esc(String(a.prompt || 'Run').split('\n')[0]), a.schedOff ? 'paused' : esc(schedText(a.schedule)), `data-act="edit" data-id="${a.id}"`) : '')
    + autos.map(x => prow(ICON.calendar, esc(x.label), x.on ? esc(schedText(x.schedule)) : 'paused', `data-act="auto-open" data-id="${x.id}"`)).join('')
    + (ups.length ? prow(ICON.branch, `After ${esc(ups.join(', '))}`, a.after && a.after.loop ? 'sends feedback back' : 'picks up', `data-act="edit" data-id="${a.id}"`) : '')
    + downs.map(d => prow(ICON.branch, `Then ${esc(d.name)}`, 'takes over', `data-act="chat" data-id="${d.id}"`)).join('')
  out.push(sec('Automations', auto + lookRow(a) + (auto ? '' : `<button class="pr add" data-act="auto-new" data-id="${a.id}">${ICON.plus}<span class="t">Do something at a set time</span></button>`), auto ? `<button class="btn sm icon ghost" data-act="auto-new" data-id="${a.id}" title="New automation">${ICON.plus}</button>` : ''))
  const link = ups.length || downs.length ? '' : `<button class="lnk" data-act="bee-link" data-id="${a.id}">${p ? 'Change' : 'Link to a project'}</button>`          // a squad shares one folder
  const sp = spaceById((chatById(chatId) || {}).space)          // the chat in front is in a workspace
  const at = projHere(a)
  out.push(sec('Works in', (at ? prow(projTile(at, 16), esc(at.name), esc(tilde(at.path, S.home)), 'data-act="bee-tab" data-k="project"') : prow(ICON.folder, esc(baseName(a.workspace)), esc(tilde(a.workspace, S.home)), 'data-act="bee-tab" data-k="files"')) + (sp ? prow(ICON.branch, esc(sp.name), esc(sp.branch), 'data-act="bee-tab" data-k="files"') : ''), link))
  const rooms = R.rooms.filter(r => !queens(r) && r.members.includes(a.id))
  if (rooms.length) out.push(sec('Groups', rooms.map(r => prow(`<span class="ric">${roomIcon(r, 16)}</span>`, esc(r.name), plural(roomBees(r).length, 'bee'), `data-act="room-main" data-id="${r.id}"`)).join('')))
  out.push(filesSec([a.id]))
  return out.join('')
}

// ───────── Files: the bee itself, and the folder it works in ─────────
// Its role, memories and skills are kept by the app and listed first, under the names they go by. Every file opens in the editor of the chat in front
let BF = null, tree = null, bfBusy = false, FS = null, dotfiles = saved('dotfiles', 'show') !== 'hide', skOpen = saved('sk-open', 'yes') !== 'no'
const loadBeeFiles = debounce(async () => {
  if (view !== 'bee' || beeTab !== 'files' || bfBusy) return
  bfBusy = true
  const id = beeId, chat = chatId, at = roundKey(), same = tree && tree.id === chat, dirs = same ? (tree.at === at ? [] : ['', ...tree.open]) : ['']          // after every round the open folders are read again
  const [f, ...got] = await Promise.all([hive.call('beeFiles', chat), ...dirs.map(d => hive.call('ls', chat, d))])
  bfBusy = false
  if (id !== beeId || chat !== chatId) return loadBeeFiles()
  if (f && !f.error) BF = { id, ...f }
  if (dirs.length) {
    const t = { id: chat, at, dirs: {}, open: same ? tree.open : new Set() }
    got.forEach((r, i) => { if (r && !r.error) t.dirs[dirs[i]] = r; else t.open.delete(dirs[i]) })
    if (same) for (const k of tree.open) if (!t.dirs[k] && tree.dirs[k] && !dirs.includes(k)) t.dirs[k] = tree.dirs[k]          // opened while this was under way
    tree = t
  }
  drawFiles()
}, 60)
const roundKey = () => { const c = chatById(chatId) || {}; return [c.status === 'running' ? 'on' : c.lastRunAt || '', treeN].join() }
let treeN = 0
const readTree = () => { treeN++; loadBeeFiles() }
window.addEventListener('focus', () => { if (view === 'bee' && beeTab === 'files') readTree() })
function drawFiles() { if (view !== 'bee' || beeTab !== 'files' || $('#bf-q:focus') || !byId(beeId)) return; const el = $('#bee-body'), at = el.scrollTop; setHtml(el, beeFilesHtml(byId(beeId))); el.scrollTop = at }
const OWN_ICON = { 'SOUL.md': 'smile', 'MEMORY.md': 'brain', 'PROJECT.md': 'folder', 'HIVE.md': 'hive' }, READ_FIRST = ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md', 'CLAUDE.local.md']
const car = open => `<span class="car${open ? ' open' : ''}">${ICON.caret}</span>`
const ownRow = (f, deep = 0) => `<button class="fr own${fileAt.get(chatId) === 'own:' + f.key ? ' sel' : ''}" data-act="own-open" data-k="${esc(f.key)}" title="${esc(deep ? f.sub || f.name : f.name)}" style="padding-left:${8 + deep * 14}px"><span class="car"></span>${deep ? ICON.doc : ICON[OWN_ICON[f.name]] || ICON.doc}<span class="t ell">${esc(f.name)}</span><span class="v ell">${deep ? (f.own ? 'only this bee' : '') : esc(f.sub)}</span></button>`
// What git says of a file here: its letter, the same as on the Changes tab
const gitOf = rel => { if (!BC || BC.id !== chatId || !BC.repo) return ''; const f = (BC.prefix ? BC.prefix + '/' : '') + rel; BC.by = BC.by || new Map(BC.open.map(x => [x.file, x.st])); return BC.by.get(f) || '' }
function treeRows(rel, deep) {
  const list = tree && tree.id === chatId && tree.dirs[rel], pad = n => `style="padding-left:${8 + n * 14}px"`
  if (!list) return `<div class="fr dim" ${pad(deep)}><span class="car"></span>Looking…</div>`
  return list.items.filter(x => dotfiles || !x.name.startsWith('.')).map(x => {
    const p = rel ? `${rel}/${x.name}` : x.name, open = x.dir && tree.open.has(p), st = x.dir ? '' : gitOf(p), first = !rel && READ_FIRST.includes(x.name)
    return `<button class="fr${x.name.startsWith('.') ? ' dot' : ''}${!x.dir && fileAt.get(chatId) === p ? ' sel' : ''}" data-act="${x.dir ? 'tree-dir' : 'tree-file'}" data-p="${esc(p)}"${x.dir ? ' data-d="1"' : ''} title="${esc(p)}" ${pad(deep)}>${x.dir ? car(open) + (open ? ICON.folderOpen : ICON.folder) : `<span class="car"></span>${fileIcon(x.name)}`}<span class="t ell${st ? ' g-' + st : ''}">${esc(x.name)}</span>${st ? `<span class="gl g-${st}">${st}</span>` : first ? '<span class="v ell">read at the start</span>' : ''}</button>${open ? treeRows(p, deep + 1) : ''}`
  }).join('') + (list.more ? `<div class="fr dim" ${pad(deep)}><span class="car"></span>${list.more} more not shown</div>` : '') || `<div class="fr dim" ${pad(deep)}><span class="car"></span>${deep ? 'Empty' : 'Nothing in it yet'}</div>`
}
const fxHead = (name, sub, btns = '') => `<div class="fx-h"><b class="ell">${esc(name)}</b><span class="faint ell grow" title="${esc(sub)}">${esc(sub)}</span>${btns}</div>`
const ibtn = (act, icon, title, on = false, attrs = '') => `<button class="ib sm${on ? ' on' : ''}" data-act="${act}" title="${title}" ${attrs}>${ICON[icon]}</button>`
const folderOf = a => { const c = chatById(chatId) || a, sp = c.space && spaceById(c.space), p = projOf(a); return sp ? { name: sp.name, path: sp.path } : { name: p ? p.name : baseName(a.workspace), path: a.workspace } }
function beeFilesHtml(a) {
  if (!BF || BF.id !== a.id) return '<div class="mute pad">Looking…</div>'
  const d = folderOf(a), n = BF.skills.length
  return fxHead(a.plain ? 'What it starts with' : a.name, '') + BF.own.map(f => ownRow(f)).join('')
    + `<div class="fr own" role="button" tabindex="0" data-act="sk-fold" title="The skills it starts with">${car(skOpen && n)}${ICON.blocks}<span class="t">skills</span><span class="v">${n || 'none yet'}</span><button class="ib sm hv" data-act="skill-new" ${a.plain ? `data-project-for="${a.plain}" title="Write a skill for this project"` : `data-bee-for="${a.id}" title="Write a skill only this bee gets"`}>${ICON.plus}</button></div>` + (skOpen ? BF.skills.map(f => ownRow(f, 1)).join('') : '')
    + `<div class="fx-gap"></div>` + fxHead(d.name, tilde(d.path, S.home), ibtn('bf-find', 'search', 'Search the files', !!FS) + ibtn('bf-fold', 'fold', 'Close all folders') + ibtn('tree-again', 'refresh', 'Look again') + ibtn('bf-more', 'more', 'More'))
    + (FS ? `<div class="bf-s">${ICON.search}<input type="text" id="bf-q" spellcheck="false" autocomplete="off" placeholder="A name, or text in a file" value="${esc(FS.q)}"><button class="ib sm" data-act="bf-find" title="Close (Esc)">${ICON.x}</button></div><div id="bf-found">${foundRows()}</div>` : `<div id="bf-tree">${treeRows('', 0)}</div>`)
}
// Search: names first, then the lines that hold the text
function foundRows() {
  if (!FS.q.trim()) return ''
  if (!FS.got) return '<div class="fr dim">Searching…</div>'
  const { names, hits, more } = FS.got, by = new Map(), q = FS.q, last = p => p.slice(p.lastIndexOf('/') + 1), dir = p => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '')
  for (const h of hits) by.set(h.rel, [...(by.get(h.rel) || []), h])
  if (!names.length && !by.size) return '<div class="fr dim">Nothing found</div>'
  return names.map(n => { const d = n.endsWith('/'), p = n.replace(/\/$/, ''); return `<button class="fr" data-act="${d ? 'bf-into' : 'tree-file'}" data-p="${esc(p)}"${d ? ' data-d="1"' : ''} title="${esc(p)}">${d ? ICON.folder : fileIcon(p)}<span class="t ell">${esc(last(p))}</span><span class="faint ell">${esc(dir(p))}</span></button>` }).join('')
    + [...by].map(([p, hs]) => `<button class="fr" data-act="tree-file" data-p="${esc(p)}" title="${esc(p)}">${fileIcon(p)}<span class="t ell">${esc(last(p))}</span><span class="faint ell">${esc(dir(p))}</span><span class="v">${hs.length}</span></button>` + hs.slice(0, 20).map(h => `<button class="fr hit" data-act="tree-file" data-p="${esc(p)}" data-line="${h.line}"><span class="ln">${h.line}</span><span class="ell">${esc(h.text.slice(0, h.col).trimStart())}<mark>${esc(h.text.slice(h.col, h.col + q.length))}</mark>${esc(h.text.slice(h.col + q.length))}</span></button>`).join('')).join('')
    + (more ? '<div class="fr dim">Only the first 200 lines are shown</div>' : '')
}
const findFiles = debounce(async () => {
  const q = FS && FS.q, id = chatId
  if (!q || !q.trim()) return
  const [names, g] = await Promise.all([hive.call('findFiles', id, q.trim()), q.trim().length > 1 ? hive.call('grepFiles', id, q) : null])
  if (!FS || FS.q !== q || id !== chatId) return
  FS.got = { names: Array.isArray(names) ? names : [], hits: (g && g.hits) || [], more: !!(g && g.more) }
  if ($('#bf-found')) $('#bf-found').innerHTML = foundRows()
}, 160)
document.addEventListener('input', e => { if (e.target.id === 'bf-q' && FS) { FS.q = e.target.value; FS.got = null; $('#bf-found').innerHTML = foundRows(); findFiles() } })
// What can be done with a file or folder of the tree. p '' is the folder itself
const parentDir = p => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '')
async function newIn(dir, folder) {
  const name = await askText(folder ? 'New folder' : 'New file', '', 200, dir ? `In ${dir}` : ''), id = chatId
  if (!name) return
  const r = await call('newPath', id, (dir ? dir + '/' : '') + name, folder)
  if (!r) return
  for (let d = folder ? r.rel : parentDir(r.rel); d; d = parentDir(d)) tree.open.add(d)
  readTree()
  if (!folder) showFrame(id, { tab: 'files', file: r.rel })
}
function treeMenu(e, p, isDir) {
  const id = chatId, dir = isDir ? p : parentDir(p), name = baseName(p), copy = async t => { try { await navigator.clipboard.writeText(t); toast('Copied') } catch { toast('Could not copy', 'err') } }
  showCtx(e, [
    p && !isDir && { label: 'Open', icon: ICON.doc, run: () => showFrame(id, { tab: 'files', file: p }) },
    p && { label: 'Mention in the chat', icon: ICON.at, run: () => showFrame(id, { tab: 'chat', at: p + (isDir ? '/' : '') }) }, '-',
    { label: 'New file…', icon: ICON.newFile, run: () => newIn(dir, false) }, { label: 'New folder…', icon: ICON.newFolder, run: () => newIn(dir, true) },
    p && { label: 'Rename…', icon: ICON.edit, run: async () => { const to = await askText('Rename', name, 200), r = to && to !== name && await call('renamePath', id, p, (parentDir(p) ? parentDir(p) + '/' : '') + to); if (r) { if (tree.open.delete(p)) tree.open.add(r.rel); if (frames.has(id)) say(id, { moved: [p, r.rel] }); readTree() } } }, '-',
    { label: 'Copy path', icon: ICON.copy, run: async () => { const l = await hive.call('locate', id, [p || '.']); copy((Array.isArray(l) && l[0] && l[0].abs) || p) } }, p && { label: 'Copy relative path', icon: ICON.copy, run: () => copy(p) },
    { label: 'Show in Finder', icon: ICON.finder, run: () => (p ? call('revealPath', id, p) : call('reveal', id)) },
    !p && { label: 'Show hidden files', icon: dotfiles ? ICON.check : ICON.eye, run: () => { dotfiles = !dotfiles; keep('dotfiles', dotfiles ? 'show' : 'hide'); drawFiles() } }, '-',
    p && { label: 'Move to Trash', icon: ICON.trash, danger: true, run: async () => { if (confirm(`Move ${name}${isDir ? ' and everything in it' : ''} to the Trash?`) && await call('trashPath', id, p)) { tree.open.delete(p); if (frames.has(id)) say(id, { moved: [p, null] }); readTree() } } },
  ])
}
const say = (id, m) => { const f = frames.get(id); if (f && f._up) f.contentWindow.postMessage({ hive: 'show', ...m }, '*') }
// A right click in the panel: on a file of the tree, or one that changed. True when it was one of these
function rowMenu(e) { const n = e.target.closest('#bee-body :is(#bf-tree, #bf-found) .fr[data-p]'), f = e.target.closest('#bee-body .bcf'); if (n) treeMenu(e, n.dataset.p, !!n.dataset.d); else if (f) changeMenu(e, f.dataset.p); return n || f }
// The newest files and links of these bees. The list is the Files page's
function filesSec(ids, n = 5) {
  const all = (OUT.items || []).filter(x => ids.includes(x.bee) && x.type !== 'code')
  if (!all.length) return ''
  const where = x => (x.kind === 'link' ? '' : baseName(x.dir || ''))
  return sec('Made lately', all.slice(0, n).map(x => `<button class="pr" data-act="out-item" data-i="${OUT.items.indexOf(x)}" title="${esc(x.kind === 'link' ? x.url : x.abs)}">${x.kind === 'link' ? ICON.link : fileIcon(x.name)}<span class="t ell">${esc(x.kind === 'link' ? x.label || x.url.replace(/^https?:\/\//, '') : x.name)}${where(x) ? `<span>${esc(where(x))}</span>` : ''}</span><span class="v">${agoShort(x.t)}</span></button>`).join(''), all.length > n ? `<button class="lnk" data-act="files-of" data-id="${ids.length === 1 ? ids[0] : ''}">All ${all.length}</button>` : '')
}

// ───────── Changes: where the branch stands, the next step for it, and the files ─────────
// scope: 'all' is everything since the branch left its base, '' what is not committed, else the id of one commit
let BC = null, BP = null, bcBusy = false, bcAct = '', bcScope = 'all', bcFind = null, bcTree = saved('bc-tree', 'no') === 'yes', bcMsg = ''
const bcKey = () => { const c = chatById(chatId) || {}; return [chatId, c.status === 'running' ? 'on' : c.lastRunAt || '', JSON.stringify(c.changes || ''), bcScope].join() }
async function loadBeeChanges(again) {
  if (BC && BC.id !== chatId && bcScope.length > 3) bcScope = 'all'          // a commit of another folder
  const key = bcKey()
  if (bcBusy || (!again && BC && BC.key === key)) return
  bcBusy = true
  const id = chatId, r = await hive.call('changes', id, bcScope).catch(e => ({ error: e.message }))
  bcBusy = false
  if (id !== chatId) return loadBeeChanges()
  if (!BC || BC.id !== id) { bcMsg = ''; bcFind = null }
  BC = { ...(r && !r.error ? r : { err: (r && r.error) || 'Git did not answer' }), id, key }
  if (view !== 'bee' || !['changes', 'files'].includes(beeTab)) return
  beeTab === 'files' ? drawFiles() : drawChanges()
  if (beeTab === 'changes' && BC.origin && (!BP || BP.id !== id || BP.head !== BC.head || BP.branch !== BC.branch)) {
    BP = { id, head: BC.head, branch: BC.branch }
    const pr = await hive.call('prStatus', id).catch(() => null)
    if (BP.id === id && pr && !pr.error && !pr.none) { BP.pr = pr; drawChanges() }
  }
}
const drawChanges = () => { if (view === 'bee' && beeTab === 'changes' && !$('#bee-body :is(#bc-msg, #bc-q):focus')) { $('#bee-body')._h = ''; renderBee() } }
const fromTop = f => (BC.prefix && f.startsWith(BC.prefix + '/') ? f.slice(BC.prefix.length + 1) : f)          // git names a file from the top of the repo, the chat from its own folder
const canPr = () => BC.origin && !(BP && BP.id === BC.id && BP.pr && BP.pr.state !== 'MERGED' && BP.pr.state !== 'CLOSED')
// What comes next for this branch, as the one button: [what, label, icon]
function gitNext() {
  const n = BC.open.length
  return n ? ['commit', `Commit ${plural(n, 'file')}`, 'check'] : !BC.head ? null : BC.up && BC.upBehind ? ['pull', `Pull ${plural(BC.upBehind, 'commit')}`, 'cloudDown'] : BC.origin && !BC.up ? ['push', 'Publish branch', 'cloudUp']
    : BC.upAhead ? ['push', `Push ${plural(BC.upAhead, 'commit')}`, 'cloudUp'] : BC.isolated && BC.toMerge ? ['merge', `Merge into ${BC.mainBranch}`, 'merge'] : BC.origin ? ['fetch', 'Look for new commits', 'refresh'] : null
}
function beeChanges() {
  if (!BC || BC.id !== chatId) return '<div class="mute pad">Looking…</div>'
  const d = folderOf(byId(beeId)), none = (t, sub, more = '') => `<div class="bc-0"><b>${t}</b><span>${sub}</span>${more}</div>`
  if (BC.err) return none('Git could not read this folder', esc(BC.err), `<button class="btn sm" data-act="bc-again">${ICON.refresh}Try again</button>`)
  if (!BC.repo) return none('No history here yet', `${esc(d.name)} is not a git repository, so there is nothing to compare with.`, `<button class="btn sm" data-act="bc-do" data-k="init" title="git init, in ${esc(tilde(d.path, S.home))}">${ICON.branch}Keep a history of this folder</button>`)
  const busy = ['running', 'paused'].includes((chatById(chatId) || {}).status), next = gitNext(), pr = !canPr() && BP && BP.pr, off = !BC.ahead && !BC.upAhead ? 'There are no new commits to open one for' : BC.open.length ? 'Commit first' : ''
  const stand = [BC.ahead && `${BC.ahead} ahead of ${BC.base}`, BC.behind && `${BC.behind} behind${BC.ahead ? '' : ' ' + BC.base}`].filter(Boolean).join(' · ')
  return `<div class="bc-b"><button class="bc-br" data-act="bc-branch" title="${esc(BC.branch)}">${ICON.branch}<span class="ell">${esc(BC.branch || 'main')}</span>${ICON.caret}</button>${pr ? `<button class="btn sm" data-act="bc-do" data-k="pr-open" title="${esc(pr.title)}">${ICON.pr}#${pr.number}</button>` : canPr() ? `<button class="btn sm${off ? '' : ' primary'}" data-act="bc-do" data-k="pr" ${off ? `disabled title="${off}"` : ''}>Create PR</button>` : ''}</div>`
    + (stand ? `<div class="bc-l ell">${esc(stand)}</div>` : '')
    + (BC.open.length ? `<div class="bc-c"><textarea id="bc-msg" rows="2" placeholder="Message" spellcheck="false">${esc(bcMsg)}</textarea><button class="ib sm" data-act="bc-write" title="Write the message from the changes">${ICON.spark}</button></div>` : !BC.files.length && !(bcScope.length > 3) ? none(BC.head ? 'No changes' : 'No commits yet', !BC.head ? 'What changes in this folder from now on shows here' : BC.base ? `Nothing ahead of ${esc(BC.base)}` : 'Everything is committed') : '')
    + (next ? `<div class="bc-go"><button class="btn sm${next[0] === 'commit' ? ' primary' : ''}" data-act="bc-do" data-k="${next[0]}" ${bcAct || (busy && next[0] !== 'fetch' && next[0] !== 'push') ? `disabled title="${bcAct ? '' : 'Wait for this round to finish'}"` : ''}>${bcAct ? '<span class="spin"></span>' : ICON[next[2]]}${esc(next[1])}</button><button class="btn sm${next[0] === 'commit' ? ' primary' : ''}" data-act="bc-menu" title="More to do with this branch">${ICON.caret}</button></div>` : '')
    + bcList()
}
function bcList() {
  const one = bcScope.length > 3 && BC.log.find(x => x.id === bcScope), name = one ? one.subject : bcScope === 'all' ? 'All changes' : 'Not committed', sum = k => BC.files.reduce((t, f) => t + (f[k] || 0), 0)
  return `<div class="bc-s">${bcFind !== null ? `<div class="bf-s">${ICON.search}<input type="text" id="bc-q" spellcheck="false" autocomplete="off" placeholder="Part of a name" value="${esc(bcFind)}"><button class="ib sm" data-act="bc-find" title="Close (Esc)">${ICON.x}</button></div>` : `<button class="bc-sc" data-act="bc-scope" title="What is listed"><span class="ell">${esc(name)}</span>${ICON.caret}</button><span class="faint">${BC.files.length}</span>${BC.files.length ? `<span class="cn">${sum('add') ? `<i>+${sum('add')}</i> ` : ''}${sum('del') ? `<u>−${sum('del')}</u>` : ''}</span>` : ''}<span class="grow"></span>${ibtn('bc-find', 'search', 'Find a file')}${ibtn('bc-tree', bcTree ? 'list' : 'tree', bcTree ? 'As a list' : 'By folder')}${ibtn('bc-more', 'more', 'More')}`}</div><div id="bc-files">${bcRows()}</div>`
}
function bcRows() {
  const q = (bcFind || '').trim().toLowerCase(), all = BC.files.filter(f => !q || f.file.toLowerCase().includes(q)), loose = new Set(BC.open.map(x => x.file))
  if (q && !all.length) return '<div class="fr dim">No file of that name has changed</div>'
  const row = (f, deep) => { const i = f.file.lastIndexOf('/'), open = loose.has(f.file); return `<div class="fr bcf" data-p="${esc(f.file)}" title="${esc(f.was ? `${f.was} → ${f.file}` : f.file)}"${deep ? ' style="padding-left:22px"' : ''}><button class="go" data-act="bc-file" data-p="${esc(f.file)}">${fileIcon(f.file)}<span class="t ell">${esc(f.file.slice(i + 1))}</span>${deep ? '' : `<span class="faint ell">${esc(i > 0 ? f.file.slice(0, i) : '')}</span>`}</button>${f.binary ? '' : `<span class="cn">${f.add ? `<i>+${f.add}</i> ` : ''}${f.del ? `<u>−${f.del}</u>` : ''}</span>`}${open && bcScope.length <= 3 ? `<button class="ib sm hv" data-act="bc-back" data-p="${esc(f.file)}" title="Put it back as it was at the last commit">${ICON.undo}</button>` : ''}<span class="gl g-${esc(f.st)}">${esc(f.st)}</span></div>` }
  const rows = l => { if (!bcTree) return l.map(f => row(f)).join(''); const by = new Map(); for (const f of l) { const d = parentDir(f.file); by.set(d, [...(by.get(d) || []), f]) } return [...by].sort((x, y) => x[0].localeCompare(y[0])).map(([d, fs]) => (d ? `<div class="fr dim">${ICON.folder}<span class="ell">${esc(d)}</span></div>` : '') + fs.map(f => row(f, !!d)).join('')).join('') }
  const mine = all.filter(f => loose.has(f.file)), rest = all.filter(f => !loose.has(f.file)), head = (t, n) => `<div class="bc-h">${t}<span>${n}</span></div>`
  return bcScope === 'all' && mine.length && rest.length ? head('Not committed', mine.length) + rows(mine) + head('Committed on this branch', rest.length) + rows(rest) : rows(all)
}
// The step that was asked for; the list is read again after it. Commit and push is two steps
async function gitDo(k) {
  const id = chatId, step = async (what, ...x) => { bcAct = what; drawChanges(); const r = await call(what, id, ...x); bcAct = ''; return r }
  if (k === 'pr-open') return BP && BP.pr && call('openLink', BP.pr.url)
  if (k === 'pr') return showFrame(id, { tab: 'changes', scope: '', pr: true })
  if (k === 'commit' || k === 'commit-push') {
    const m = bcMsg.trim()
    if (!m) { const b = $('#bc-msg'); return b && b.focus() }
    if (document.activeElement) document.activeElement.blur()
    if (await step('commit', m)) { bcMsg = ''; if (k === 'commit-push') { if (await step('gitPush')) toast('Committed and pushed') } else toast('Committed') }
  }
  if (k === 'push' && await step('gitPush')) toast('Pushed')
  if (k === 'pull' && await step('gitPull')) toast('Up to date')
  if (k === 'fetch' && await step('gitFetch')) toast('Looked')
  if (k === 'init' && await step('gitInit')) toast('From now on its changes show here')
  if (k === 'merge' && await step('mergeBack')) toast(`Merged into ${BC.mainBranch}`)
  if (k === 'discard') { if (!confirm(`Put ${plural(BC.open.length, 'file')} back as at the last commit? This cannot be undone.`) || !await step('discard')) return }
  loadBeeChanges(true)
}
function changeMenu(e, p) {
  const id = chatId, rel = fromTop(p), f = BC.files.find(x => x.file === p), open = BC.open.some(x => x.file === p)
  showCtx(e, [{ label: 'Show what changed', icon: ICON.pr, run: () => showDiff(p) }, f.st !== 'D' && { label: 'Open the file', icon: ICON.doc, run: () => showFrame(id, { tab: 'files', file: rel }) }, { label: 'Mention in the chat', icon: ICON.at, run: () => showFrame(id, { tab: 'chat', at: rel }) }, '-',
    { label: 'Copy relative path', icon: ICON.copy, run: async () => { try { await navigator.clipboard.writeText(rel); toast('Copied') } catch { toast('Could not copy', 'err') } } }, f.st !== 'D' && { label: 'Show in Finder', icon: ICON.finder, run: () => call('revealPath', id, rel) }, '-',
    open && { label: 'Put it back…', icon: ICON.undo, danger: true, run: () => putBack(p) }])
}
// A file that changed since the last commit shows that change; one that is committed shows what the branch did to it
const showDiff = p => showFrame(chatId, { tab: 'changes', diff: p, scope: bcScope === 'all' && BC.open.some(x => x.file === p) ? '' : bcScope })
async function putBack(p) {
  const f = BC.open.find(x => x.file === p)
  if (f && confirm(f.st === 'A' || f.st === 'U' ? `Move the new file ${baseName(p)} to the Trash?` : `Put ${baseName(p)} back as it was at the last commit? What changed in it since is lost.`) && await call('gitBack', chatId, p, f.was || '')) loadBeeChanges(true)
}
document.addEventListener('input', e => { if (e.target.id === 'bc-msg') bcMsg = e.target.value; if (e.target.id === 'bc-q') { bcFind = e.target.value; $('#bc-files').innerHTML = bcRows() } })
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && e.target.id === 'bf-q') { e.stopPropagation(); BEE_ACT['bf-find']() }
  if (e.key === 'Escape' && e.target.id === 'bc-q') { e.stopPropagation(); BEE_ACT['bc-find']() }
  if (e.key === 'Enter' && e.metaKey && e.target.id === 'bc-msg') { e.preventDefault(); gitDo('commit') }
  if (e.key === 'Enter' && e.target.id === 'bf-q' && !e.isComposing) { const b = $('#bf-found .fr[data-act]'); if (b) b.click() }
})

function beeMemory(a) {
  if (!G) return '<div class="mute pad">Looking…</div>'
  const p = projOf(a), lines = md => (md ? plural(md.split('\n').filter(l => l.trim() && !/^#/.test(l.trim())).length, 'line') : 'empty')
  return sec(a.staff ? 'What you told it' : 'What it has learned', memCard(a.id, `<span class="dot" style="background:${esc(a.color)}"></span><b class="round">${a.staff ? 'About its own work' : 'Its own memory'}</b>`, G.agents[a.id] || '', a.staff && !a.keeper ? `Nothing yet. Tell it how you want the ${a.staff === 'dreamer' ? 'memories' : 'skills'} kept, and it does so at night too.` : ''))
    + sec('It also starts with', (p ? prow(projTile(p, 16), `Notes for ${esc(p.name)}`, lines((G.notes || {})[p.id]), 'data-act="bee-tab" data-k="project"') : '') + prow(ICON.hive, 'Shared memory', lines(G.hive), 'data-act="mem-hive"'))
    + `<div class="mute pad">${G.memoryInject ? (a.staff ? 'What you tell it to remember is kept here. What you write here stays.' : 'Dreamer reads its chats overnight and keeps this up to date. What you write here stays.') : 'New sessions are not given memory: switch that on under Memory.'} A change counts from its next session.</div>`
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
  return sec(`Only ${esc(a.name)}`, own.map(s => skillRow(a, s)).join('') || `<button class="side-new" data-act="skill-new" data-bee-for="${a.id}">${ICON.plus}Write a skill only this bee gets</button>`, own.length ? add('bee-for', a.id) : '')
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
const projNotes = p => sec('Notes', G ? memCard(p.id, '<b class="round">Every bee and chat here gets these</b>', (G.notes || {})[p.id] || '', 'How the project is built, what to watch out for, what is off limits. Whoever works here starts with it.') : '')
const projSkills = p => sec('Skills', (G ? G.skills.filter(s => s.scope && s.scope.projects.includes(p.id)) : []).map(s => `<div class="sk"><button class="main" data-act="skill-edit" data-n="${esc(s.name)}"><span class="nm ell">${esc(s.name)}</span><span class="ds">${esc(s.description) || 'No description'}</span></button></div>`).join('') + `<button class="side-new" data-act="skill-new" data-project-for="${p.id}">${ICON.plus}Write a skill for this project</button>`)
const projTalks = p => sec('Chats', talksOf(p).slice(0, 8).map(c => prow(c.status === 'running' ? '<span class="spin"></span>' : beeFace(c, 20), esc(chatName(c)), view === 'bee' && c.id === chatId ? 'this one' : chatAt(c) ? agoShort(chatAt(c)) : '', `data-act="talk" data-id="${c.id}"`)).join('') + `<button class="side-new" data-act="talk-new" data-id="${p.id}">${ICON.plus}New chat here</button>`)
function beeProject(a) {
  const p = projHere(a)
  const bees = beesIn(p)
  return `<div class="pj">${projTile(p, 36)}<div class="grow"><b class="round ell">${esc(p.name)}</b><div class="sub ell" title="${esc(p.path)}">${esc(tilde(p.path, S.home))}</div></div><button class="btn sm icon ghost" data-act="project-more" data-id="${p.id}" title="More">${ICON.more}</button></div>`
    + projTalks(p) + spacesHtml(p)
    + sec('Bees', bees.map(b => prow(statusOf(b) === 'running' ? '<span class="spin"></span>' : beeFace(b, 22), esc(b.name), b.id === a.id ? 'this one' : esc(STATUS[b.status] || b.status), `data-act="chat" data-id="${b.id}"`)).join('') + (S.agents.length < S.max ? `<button class="side-new" data-act="project-hatch" data-id="${p.id}">${ICON.plus}New bee in this folder</button>` : ''))
    + projNotes(p) + projSkills(p) + filesSec([...bees, hostOf(p)].filter(Boolean).map(b => b.id), 8)
}
// Picking a project goes to work in it: the chat that was busy there last, of a bee or of the project itself, with the project beside it. Where there is none yet, a new one begins
function projectChat(id) {
  const p = projById(id)
  if (!p) return toast('No longer exists')
  const b = beesIn(p).sort((x, y) => lastAt(y) - lastAt(x))[0], t = talksOf(p)[0]
  if (!b && !t) return newTalk(id)
  if (t && (!b || chatAt(t) > lastAt(b))) { beeFrom = 'project'; return openBee(t.id) }
  beeTab = 'project'; beeFrom = 'project'; panelOpen = true; tabWas = ''
  openLast(b.id)
}
function openProject(id) { if (!projById(id)) return toast('No longer exists'); if (memEdit && memEdit !== id) memEdit = null; projId = id; show('project') }
// A bee as a row: what it said last, its part in a squad, how it is doing
const beeRow = b => `<div class="au" data-bee="${b.id}"><div class="au-h"><button class="main" data-act="chat" data-id="${b.id}">${beeFace(b, 34)}<span class="grow"><b class="ell">${esc(b.name)}</b><span class="sub ell">${esc(chatLine(b)[1])}</span></span></button>
    <span class="nx ell">${Team.inTeam(S.agents, b.id) ? esc(chatRole(b)) : ''}</span><span class="st">${pill(b.status)}</span><span class="acts">${mainBtn(b)}${iconBtns(b)}</span></div></div>`
function renderProject() {
  if (view !== 'project') return
  const p = projById(projId), el = $('#v-project')
  if (!p) return show('hive')
  if (memEdit === p.id && $('#v-project #mem-text')) return
  const bees = beesIn(p), ids = [...bees, hostOf(p)].filter(Boolean).map(b => b.id), rooms = R.rooms.filter(r => !queens(r) && r.members.some(id => ids.includes(id)))
  const run = bees.filter(b => b.status === 'running').length
  const order = [], seen = new Set()          // a squad stays together, in the order it works
  for (const b of bees) for (const m of Team.teamOf(S.agents, b.id)) if (!seen.has(m.id)) { seen.add(m.id); order.push(m) }
  setHtml(el, `<div class="page-head">${projTile(p, 44)}<div class="grow"><h1 class="round">${esc(p.name)}</h1><div class="sub">${esc(tilde(p.path, S.home))} ${bees.length ? ` · ${plural(bees.length, 'bee')}` : ''}${run ? ` · ${run} working` : ''}</div></div>
      <button class="btn icon" data-act="project-more" data-id="${p.id}" title="More">${ICON.more}</button><button class="btn" data-act="project-hatch" data-id="${p.id}">${ICON.plus}New bee here</button><button class="btn primary" data-act="talk-new" data-id="${p.id}">${ICON.chat}New chat</button></div>
    ${order.length ? `<h2 class="ph2 round">Bees</h2><div class="aus pbees">${order.map(beeRow).join('')}</div>` : ''}
    ${spacesHtml(p, true)}
    <div class="pcols"><div>${projTalks(p)}${projNotes(p)}</div>
      <div>${projSkills(p)}
      ${rooms.length ? sec('Groups', rooms.map(r => prow(`<span class="ric">${roomIcon(r, 16)}</span>`, esc(r.name), plural(roomBees(r).length, 'bee'), `data-act="room-main" data-id="${r.id}"`)).join('')) : ''}${filesSec(ids, 8)}</div></div>`)
}
function projectMenu(e, id) {
  const p = projById(id)
  if (!p) return
  showCtx(e, [
    { label: 'New chat', icon: ICON.chat, run: () => newTalk(id) },
    { label: 'Overview', icon: ICON.folder, run: () => openProject(id) },
    { label: 'New bee here…', icon: ICON.plus, run: () => openHatch({ workspace: p.path }) },
    { label: 'New workspace…', icon: ICON.branch, run: () => openSpace({ project: id }) },
    { label: 'Setup command…', icon: ICON.terminal, run: () => openSetup(id) },
    { label: 'Rename', icon: ICON.edit, run: () => { projRen = id; renderProjects(); const i = $('#proj-rename'); if (i) { i.focus(); i.select() } } },
    { label: 'Show in Finder', icon: ICON.finder, run: () => call('projectReveal', id) },
    ...(beesIn(p).length ? [] : ['-', { label: 'Remove from the list', icon: ICON.trash, danger: true, run: async () => { if (confirm(`Remove ${p.name} from the list? Its notes${hostOf(p) && chatsOf(hostOf(p)).length ? ' and chats' : ''} go too; the folder is untouched.`)) await call('projectRemove', id) } }]),
  ])
}
const spaceById = id => (S.spaces || []).find(x => x.id === id)
const spacesOf = p => (S.spaces || []).filter(x => x.project === p.id)
const spaceChats = x => (S.chats || []).filter(c => c.space === x.id).sort((p, q) => chatAt(q) - chatAt(p))
// In the project's page and tab: its workspaces
function spacesHtml(p, page) {
  const list = spacesOf(p), rows = list.map(x => `<div class="ws-card" data-space="${x.id}"><button class="main" data-act="space-open" data-id="${x.id}">${ICON.branch}<span class="grow"><b class="ell">${esc(x.name)}</b><span class="sub ell">${esc(x.branch)}${x.link ? ` · ${x.link.kind === 'pr' ? 'PR' : 'issue'} #${x.link.number}` : ''}</span></span></button><span class="ags">${spaceChats(x).slice(0, 5).map(c => agentChip(c, 20)).join('')}</span><button class="btn sm icon ghost" data-act="space-more" data-id="${x.id}" title="More">${ICON.more}</button></div>`).join('')
  const add = `<button class="btn sm ghost" data-act="space-new" data-id="${p.id}">${ICON.plus}New</button>`, none = `<button class="side-new" data-act="space-new" data-id="${p.id}">${ICON.plus}New workspace, on a branch of its own</button>`
  return sec('Workspaces', rows || none, list.length ? add : '')
}
function spaceMenu(e, id) {
  const x = spaceById(id), p = x && projById(x.project)
  if (!p) return
  const used = new Set(spaceChats(x).map(c => c.bee)), more = [...beesIn(p), ...S.agents.filter(a => !beesIn(p).includes(a))].filter(a => !used.has(a.id)).slice(0, 6), at = spaceChats(x)[0]
  showCtx(e, [
    at && { label: 'Open', icon: ICON.chat, run: () => openBee(at.id) },
    at && { label: 'Changes and pull request', icon: ICON.pr, run: () => openBee(at.id, { tab: 'changes' }) },
    { label: 'New chat', icon: ICON.plus, run: async () => { const r = await call('spaceChat', id, ''); if (r) { beeFrom = 'project'; openBee(r.id) } } },
    x.link && x.link.url && { label: `Open #${x.link.number} on GitHub`, icon: ICON.link, run: () => call('openLink', x.link.url) },
    more.length && { head: 'Another bee works in it too' }, ...more.map(a => ({ label: a.name, icon: beeFace(a, 18), run: async () => { const r = await call('spaceChat', id, a.id); if (r) openBee(r.id) } })), more.length && '-',
    { label: 'Rename…', icon: ICON.edit, run: async () => { const r = await askText('Rename the workspace', x.name, 60); if (r) call('spaceRename', id, r) } },
    { label: 'Remove…', icon: ICON.trash, danger: true, run: async () => {
      const i = await call('spaceInfo', id)
      if (i && confirm(`Remove the workspace ${x.name}?\n\n${i.kept ? `Its folder ${tilde(x.path, S.home)} was there before and stays, and so do the branch and the chats.` : `Its folder goes; the branch ${x.branch} and the chats are kept.`}${i.dirty ? '\n\nIt has changes that were never committed. They are LOST.' : ''}${i.ahead ? `\n${i.ahead} commit${i.ahead === 1 ? '' : 's'} on the branch ${i.ahead === 1 ? 'is' : 'are'} not merged yet.` : ''}`) && await call('spaceRemove', id)) toast('Removed')
    } },
  ])
}
document.addEventListener('change', async e => {
  const t = e.target
  if (t.dataset.skillOn && !(await call('skillOff', t.dataset.beeId, t.dataset.skillOn, !t.checked))) t.checked = !t.checked
})

const BEE_ACT = {
  'web-open': el => { beeTab = 'browser'; panelOpen = true; openBee(el.dataset.id) },
  'bee-tab': el => { beeTab = el.dataset.k; memEdit = null; try { localStorage.setItem('bee-tab', beeTab) } catch {} renderBee() },
  'bee-panel': () => togglePanel(),
  'own-open': el => showFrame(chatId, { tab: 'files', own: el.dataset.k }),
  'sk-fold': () => { skOpen = !skOpen; keep('sk-open', skOpen ? 'yes' : 'no'); drawFiles() },
  'bf-find': () => { FS = FS ? null : { q: '', got: null }; $('#bee-body')._h = ''; if (document.activeElement) document.activeElement.blur(); drawFiles(); if (FS) $('#bf-q').focus() },
  'bf-fold': () => { if (tree) { tree.open.clear(); drawFiles() } },
  'bf-more': el => treeMenu(under(el), '', true),
  'bf-into': async el => { FS = null; const p = el.dataset.p; for (let d = p; d; d = parentDir(d)) { tree.open.add(d); if (!tree.dirs[d]) { const r = await hive.call('ls', chatId, d); if (r && !r.error) tree.dirs[d] = r; else tree.open.delete(d) } } if (document.activeElement) document.activeElement.blur(); drawFiles(); const n = [...document.querySelectorAll('#bf-tree .fr')].find(x => x.dataset.p === p); if (n) n.scrollIntoView({ block: 'center' }) },
  'tree-dir': async el => {
    const p = el.dataset.p, t = tree
    if (t.open.has(p)) t.open.delete(p)
    else { t.open.add(p); if (!t.dirs[p]) { const r = await hive.call('ls', chatId, p); if (r && !r.error) t.dirs[p] = r; else { t.open.delete(p); if (r) toast(r.error, 'err') } } }
    drawFiles()
  },
  'tree-file': el => showFrame(chatId, { tab: 'files', file: el.dataset.p, line: +el.dataset.line || 0 }),
  'tree-again': () => { BC = null; readTree(); loadBeeChanges(true) },
  'look-menu': el => {
    const id = el.dataset.id, l = (byId(id) || {}).look || {}, set = x => call('lookSet', id, { on: true, every: l.every || 12, ...x })
    showCtx(under(el), [{ label: 'Look now', icon: ICON.eye, run: async () => { if (await call('look', id)) toast('Looking around. What it finds shows up here') } }, { head: 'By itself' }, ...[8, 12, 16, 20].map(n => ({ label: `Every ${n} hours`, icon: l.on && (l.every || 12) === n ? ICON.check : '', run: () => set({ every: n }) })), { label: 'Never', icon: l.on ? '' : ICON.check, run: () => set({ on: false }) }])
  },
  'ps-fold': el => { const k = el.dataset.k; shutSecs.has(k) ? shutSecs.delete(k) : shutSecs.add(k); keep('ps-shut', [...shutSecs]); renderBee(); if (R.open && curRoom()) paintSide(curRoom()) },
  'bc-again': () => loadBeeChanges(true),
  'bc-do': el => gitDo(el.dataset.k),
  'bc-file': el => showDiff(el.dataset.p),
  'bc-back': el => putBack(el.dataset.p),
  'bc-find': () => { bcFind = bcFind === null ? '' : null; if (document.activeElement) document.activeElement.blur(); drawChanges(); if (bcFind !== null) $('#bc-q').focus() },
  'bc-tree': () => { bcTree = !bcTree; keep('bc-tree', bcTree ? 'yes' : 'no'); drawChanges() },
  'bc-more': el => showCtx(under(el), [{ label: 'Look again', icon: ICON.refresh, run: () => loadBeeChanges(true) }, { label: 'Review side by side with the chat', icon: ICON.pr, run: () => showFrame(chatId, { tab: 'changes', scope: bcScope === 'all' && !BC.files.some(f => !BC.open.some(x => x.file === f.file)) ? '' : bcScope }) }, '-', BC.open.length && { label: 'Put everything back…', icon: ICON.undo, danger: true, run: () => gitDo('discard') }]),
  'bc-menu': el => { const n = BC.open.length, x = (k, label, icon, on) => on && { label, icon: ICON[icon], run: () => gitDo(k) }; showCtx(under(el), [x('commit', 'Commit', 'check', n), x('commit-push', 'Commit and push', 'cloudUp', n && BC.origin), '-', x('push', BC.up ? 'Push' : 'Publish branch', 'cloudUp', BC.origin && BC.head), x('pull', 'Pull', 'cloudDown', BC.up), x('fetch', 'Look for new commits', 'refresh', BC.origin), '-', x('merge', `Merge into ${BC.mainBranch}`, 'merge', BC.isolated && BC.toMerge && !n), x('pr', 'Create a pull request…', 'pr', canPr() && (BC.ahead || BC.upAhead) && !n), '-', n && { label: 'Put everything back…', icon: ICON.undo, danger: true, run: () => gitDo('discard') }]) },
  'bc-scope': el => { const pick = s => { bcScope = s; loadBeeChanges() }, on = s => (bcScope === s ? ICON.check : ''); showCtx(under(el), [{ label: BC.base ? `All changes since ${BC.base}` : 'All changes', icon: on('all'), run: () => pick('all') }, { label: 'Not committed', icon: on(''), run: () => pick('') }, BC.log.length && { head: BC.ahead ? 'Commits on this branch' : 'Latest commits' }, ...BC.log.slice(0, 20).map(c => ({ label: c.subject.length > 52 ? c.subject.slice(0, 51) + '…' : c.subject, icon: on(c.id), run: () => pick(c.id) }))]) },
  'bc-branch': async el => {
    const at = under(el), id = chatId, list = BC.isolated ? [] : await hive.call('gitNames', id), copy = async () => { try { await navigator.clipboard.writeText(BC.branch); toast('Copied') } catch { toast('Could not copy', 'err') } }
    const go = async (name, make) => { if (await call('gitSwitch', id, name, make)) { toast(`On ${name} now`); readTree(); loadBeeChanges(true) } }
    showCtx(at, [{ label: 'Copy the name', icon: ICON.copy, run: copy }, !BC.isolated && { label: 'New branch…', icon: ICON.plus, run: async () => { const n = await askText('New branch', '', 100, `Starts from ${BC.branch}. What is not committed comes along`); if (n) go(n, true) } },
      Array.isArray(list) && list.length > 1 && { head: 'Switch to' }, ...(Array.isArray(list) && list.length > 1 ? list.slice(0, 25).map(n => ({ label: n, icon: n === BC.branch ? ICON.check : '', run: () => n !== BC.branch && go(n) })) : [])])
  },
  'bc-write': async el => { el.disabled = true; el.innerHTML = '<span class="spin"></span>'; const r = await call('commitText', chatId); el.disabled = false; el.innerHTML = ICON.spark; if (r && r.text) { bcMsg = r.text; if ($('#bc-msg')) $('#bc-msg').value = r.text } },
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
  'talk-new': el => newTalk(el.dataset.id),
  talk: el => { beeFrom = 'project'; openBee(el.dataset.id) },
  'project-add': el => { const r = el.getBoundingClientRect(), p = projById(el.dataset.id), clis = otherClis((hostOf(p) || {}).engine, k => newTalk(p.id, k)); showCtx({ clientX: r.left - 160, clientY: r.bottom + 4, preventDefault() {} }, [{ label: 'New chat', icon: ICON.chat, run: () => newTalk(p.id) }, clis.length && { label: 'New chat on', icon: ICON.chat, sub: clis }, '-', { label: 'New workspace on a branch…', icon: ICON.branch, run: () => openSpace({ project: p.id }) }, { label: 'From a GitHub issue or PR…', icon: ICON.pr, run: () => { GH.project = p.id; taskTab = 'issue'; show('tasks') } }, { label: 'New bee here…', icon: ICON.plus, run: () => openHatch({ workspace: p.path }) }]) },
  'scope-all': () => { $('#scope .scope-list').hidden = true; $('#scope [data-act="scope-all"]').classList.add('on'); $('#scope [data-act="scope-some"]').classList.remove('on') },
  'scope-some': () => { $('#scope .scope-list').hidden = false; $('#scope [data-act="scope-some"]').classList.add('on'); $('#scope [data-act="scope-all"]').classList.remove('on') },
  project: el => projectChat(el.dataset.id),
  'tab-go': el => openBee(el.dataset.id),
  'tab-close': el => closeTab(el.dataset.id),
  'tab-new': el => {
    const r = el.getBoundingClientRect(), here = byId(beeId), more = S.agents.filter(a => a.id !== beeId).sort((x, y) => lastAt(y) - lastAt(x)).slice(0, 14)
    const others = here ? otherClis(here.engine, k => newChat(here.id, k)) : [], on = e => engineIcon(e, 15)
    showCtx({ clientX: r.left, clientY: r.bottom + 4, preventDefault() {} }, [
      here && { label: newChatOf(here), icon: ICON.chat, run: () => newChat(here.id) }, others.length && { head: 'New chat on' }, ...others, '-',
      here && !here.staff && { label: 'Terminal', icon: ICON.terminal, run: () => openBee(chatId, { term: 'shell' }) }, here && tabsOf(here).includes('browser') && !eng(here.engine).away && { label: 'Web page', icon: ICON.globe, run: () => { beeTab = 'browser'; panelOpen = true; openBee(chatId) } },
      here && !here.staff && { label: 'New file', icon: ICON.newFile, run: () => openBee(chatId, { make: 'file' }) },
      here && !here.staff && eng('claude').installed && { label: 'Claude Agent Teams, in a terminal', icon: on(eng('claude')), run: () => openBee(chatId, { term: 'teams' }) }, '-',
      more.length && { label: 'Open another bee', icon: ICON.hive, sub: more.map(a => ({ label: a.name, icon: beeFace(a, 18), run: () => { beeFrom = ''; openLast(a.id) } })) }, { label: 'Hatch a bee…', icon: ICON.plus, run: () => openHatch({}) }, { label: 'New group…', icon: ICON.users, run: () => openGroup() }])
  },
  'project-new': el => showCtx(under(el), [{ label: 'Open a folder…', icon: ICON.folder, run: () => BEE_ACT['project-folder']() }, { label: 'Clone from Git…', icon: ICON.cloudDown, run: () => askClone() }]),
  'project-folder': async () => { const p = await call('pickFolder'); if (typeof p !== 'string' || !p) return; const r = await call('projectAdd', p); if (r) projectChat(r.id) },
  'clone-new': () => askClone(),
  'clone-drop': el => call('cloneDrop', el.dataset.id),
  'clone-again': el => { const c = (S.clones || []).find(x => x.id === el.dataset.id); if (c) askClone({ url: c.url, parent: c.parent }) },
  'project-hatch': el => { const p = projById(el.dataset.id); if (p) openHatch({ workspace: p.path }) },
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
