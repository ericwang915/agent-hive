// Main window: everything left of the page. The bar of pages, one list of bees, groups and folders, the projects under it, and the line along the bottom
'use strict'
const VIEWS = [['hive', 'Hive', 'hive'], ['activity', 'Activity', 'bell'], ['tasks', 'Tasks', 'list'], ['autos', 'Automations', 'calendar'], ['skills', 'Skills', 'blocks'], ['memory', 'Memory', 'brain'], ['wiki', 'Wiki', 'book'], ['files', 'Files', 'files'], ['dash', 'Dashboard', 'chart']]
let railOff = saved('rail-off', ['files', 'dash'])          // pages that are not on the bar; they stay under its "…"
const onPage = v => view === v && !(R.open && R.wide)          // the page in front, unless a group covers it

function renderSide() {
  const go = ([id, label, icon], on = onPage(id)) => `<button data-act="view" data-view="${id}" class="${on ? 'on' : ''}" title="${label}">${ICON[icon]}${id === 'activity' && (needYou() || unread().length) ? `<i class="${needYou() ? 'hot' : ''}"></i>` : id === 'tasks' && ideasOf().length ? '<i></i>' : ''}</button>`
  setHtml($('#rail'), `<button data-act="to-chats" class="${onPage('bee') || onPage('project') || (R.open && R.wide) ? 'on' : ''}" title="Chats">${ICON.layers}</button>` + VIEWS.filter(([id]) => !railOff.includes(id) || onPage(id)).map(v => go(v)).join('') + `<button data-act="rail-more" title="More pages, and which of them stand here">${ICON.more}</button><span class="grow"></span>` + go(['settings', 'Settings', 'gear']))
  setHtml($('#nav'), `<button class="find" data-act="palette">${ICON.search}<span class="grow">Search</span><kbd>⌘K</kbd></button>`)
  setHtml($('#brand'), `<button class="ib" data-act="side-hide" title="${slim ? 'Show' : 'Hide'} the sidebar">${ICON.sidebar}</button><b>Agent Hive</b><span class="grow"></span><button class="ib nav" data-act="go-back" title="Back"${past.at > 0 ? '' : ' disabled'}>${ICON.left}</button><button class="ib nav" data-act="go-fwd" title="Forward"${past.at < past.list.length - 1 ? '' : ' disabled'}>${ICON.right}</button>`)
  renderChats()
  renderBar()
}
// What is left of the plan behind each CLI, as the CLI says itself (usage.js). One number stands for it in the line along the bottom: the limit that runs out first
const USE_NAME = { claude: 'Claude', antigravity: 'Gemini', codex: 'Codex' }          // Antigravity has a limit of its own for the Claude and GPT models in it; the line shows the first, the panel all
const useLeft = r => (r.resets && r.resets < Date.now() ? 100 : r.left)          // it started afresh since it was asked
const useLevel = n => (n <= 10 ? 'low' : n <= 25 ? 'mid' : '')
const useMeter = n => `<i class="um ${useLevel(n)}"><i style="width:${Math.round(n)}%"></i></i>`
const usePct = n => `${n > 0 && n < 1 ? '<1' : Math.round(n)}%`
const useRows = u => u.rows.filter(r => r.of === u.rows[0].of || !r.of)
const useIds = () => Object.keys(USE_NAME).filter(id => (S.usage.list[id] && S.usage.list[id].rows.length) || (id === 'claude' && S.usage.accounts.length))
const useWhen = r => (r.resets > Date.now() ? `resets ${midText(new Date(r.resets)).replace(/^today /, '')}` : '')
const accName = (x, all) => (x.email ? x.email + (x.org && all.some(y => y !== x && y.email === x.email) ? ` · ${x.org}` : '') : x.key ? 'API key' : x.out ? 'Not signed in' : 'Claude Code')
function useHtml() {
  return useIds().map(id => {
    const u = S.usage.list[id] || { rows: [] }, rows = useRows(u), n = Math.min(...rows.map(useLeft)), all = id === 'claude' ? S.usage.accounts : [], on = all.find(x => x.on)
    return `<button class="use${useOpen ? ' on' : ''}" data-act="use-open" title="${esc(eng(id).label)}${all.length > 1 && on ? '\n' + esc(accName(on, all)) : ''}${rows.map(r => `\n${r.name}: ${usePct(useLeft(r))} left${useWhen(r) ? ', ' + useWhen(r) : ''}`).join('')}">${engineIcon({ id }, 12)}${USE_NAME[id]}${on && on.out ? '<b class="low">sign in</b>' : rows.length ? `${useMeter(n)}<b class="${useLevel(n)}">${usePct(n)}</b><span class="l">left</span>` : ''}</button>`
  }).join('')
}
let useOpen = false
function useToggle(open = !useOpen) {
  useOpen = open
  $('#use-pop').hidden = !open
  if (open) { renderUse(); hive.call('usage', 60000) }
  renderBar()
}
const useLines = u => u.rows.map(r => `<div class="ur"><span class="k ell">${r.of ? esc(r.of) + ' · ' : ''}${r.name === 'Week' && !r.of ? 'This week' : esc(r.name.toLowerCase())}</span>${useMeter(useLeft(r))}<b class="${useLevel(useLeft(r))}">${usePct(useLeft(r))}</b><span class="w ell">${useWhen(r)}</span></div>`).join('')
// Claude Code with the accounts it can use. One is in use; the others wait until they are picked
function accHtml(u) {
  const all = S.usage.accounts, sign = S.usage.signing, busy = S.usage.busy, one = all.length === 1
  const act = (what, label, x, more = '') => `<button class="ub" data-act="acc" data-do="${what}"${x ? ` data-id="${x.id}"` : ''}${more}>${label}</button>`
  const wait = () => `<div class="us"><p>${sign.id === null ? 'Sign in with the other account on the page that opened in your browser. If it shows the one you have here, switch there first.' : 'Sign in again on the page that opened in your browser.'}</p>${sign.url ? act('link', 'Copy link', null, ' title="For another browser, or a private window"') + act('code', 'Enter code…', null, ' title="When the page shows a code instead of closing by itself"') : ''}${act('cancel', 'Cancel')}</div>`
  const head = x => `<div class="ua${x.on ? ' on' : ''}"><b class="ell" title="${esc(accName(x, all))}">${esc(accName(x, all))}</b>${x.plan && !x.out ? `<span>${esc(x.plan)}</span>` : ''}<span class="grow"></span>${x.id ? `<button class="ib" data-act="acc-more" data-id="${x.id}" title="More">${ICON.more}</button>` : ''}${x.out ? (sign ? '' : act('in', 'Sign in', x)) : x.on ? tick('In use') : act('use', 'Use', x, ' title="Bees and Queen use this account from their next message on"')}</div>`
  const rows = x => (x.out ? '' : x.usage && x.usage.rows.length ? useLines(x.usage) : `<div class="ur none">${busy.includes(x.id ? 'claude:' + x.id : 'claude') ? 'Asking…' : 'Does not say what is left'}</div>`)
  return `${one ? (all[0].out ? head(all[0]) : rows({ ...all[0], usage: u })) : all.map(x => head(x) + rows(x) + (sign && sign.id === x.id ? wait() : '')).join('')}
    ${one && sign && sign.id === '' ? wait() : ''}${sign && sign.id === null ? wait() : ''}${S.usage.note ? `<div class="us"><p>${esc(S.usage.note)}</p></div>` : ''}
    ${sign ? '' : `<div class="ur acc">${one && !all[0].out ? `<span class="ell">${esc(accName(all[0], all))}</span>` : ''}<span class="grow"></span>${act('add', 'Add account')}</div>`}`
}
function renderUse() {
  if (!useOpen) return
  const by = (S.spend && S.spend.day === dayKey() && S.spend.by) || {}, ids = [...new Set([...useIds(), ...Object.keys(by).filter(id => by[id].usd || by[id].tok)])], at = Math.min(...useIds().map(id => (S.usage.list[id] || {}).at).filter(Boolean)), busy = S.usage.busy.length > 0
  setHtml($('#use-pop'), `<div class="uh"><b>What is left</b><span class="grow"></span><button class="ib${busy ? ' busy' : ''}" data-act="use-look" title="Ask again"${busy ? ' disabled' : ''}>${ICON.refresh}</button></div>
    ${ids.map(id => { const u = S.usage.list[id], t = by[id], accs = id === 'claude' && S.usage.accounts.length
    return `<div class="uc"><div class="un">${engineIcon(eng(id).id ? eng(id) : { id }, 14)}<b>${esc(eng(id).label)}</b>${u && u.plan && !(accs > 1) ? `<span>${esc(u.plan)}</span>` : ''}<span class="grow"></span><span>${t ? `today ${[t.usd ? fmtUsd(t.usd) : '', t.tok ? fmtTok(t.tok) : ''].filter(Boolean).join(' · ')}` : ''}</span></div>${accs ? accHtml(u) : u && u.rows.length ? useLines(u) : '<div class="ur none">Does not say what is left</div>'}</div>` }).join('') || `<div class="uc none">${busy ? 'Asking the CLIs…' : 'None of the CLIs here says what is left of its plan'}</div>`}
    <div class="uf"><span class="grow">${busy ? 'Asking the CLIs…' : Number.isFinite(at) ? `Asked ${ago(at)}` : ''}</span><button data-act="use-dash">Dashboard</button></div>`)
}
function accMenu(e, id) {
  const all = S.usage.accounts, x = all.find(y => y.id === id)
  if (!x) return
  showCtx(e, [
    !x.out && { label: 'Sign in again', icon: ICON.refresh, run: () => call('account', 'in', id) }, '-',
    { label: 'Sign out and remove', icon: ICON.trash, danger: true, run: () => { if (confirm(`Sign out of ${accName(x, all)} and take it off the list? Your chats stay.`)) call('account', 'drop', id) } },
  ])
}
// The line along the bottom: what today cost, what is left of each plan, and what is going on
function renderBar() {
  const sp = S.spend && S.spend.day === dayKey() ? S.spend : { usd: 0, tok: 0 }, max = +S.settings.budget || 0
  const run = everyBee().flatMap(allOf).filter(c => c.status === 'running').length, need = needYou(), sch = S.agents.filter(scheduled).length + S.autos.filter(x => x.on).length
  setHtml($('#bar'), `<button data-act="view" data-view="dash" title="What the bees used today">Today <b>${fmtUsd(sp.usd)}</b>${max ? ` of $${max}` : ''}${sp.tok ? ` · ${fmtTok(sp.tok).replace(' tok', '')} tokens` : ''}</button>${useHtml()}<span class="grow"></span>
    ${need ? `<button class="hot" data-act="view" data-view="activity" title="What waits for you">${ICON.ask}${need} need${need === 1 ? 's' : ''} you</button>` : ''}
    ${run ? `<button data-act="view" data-view="activity" title="Your Mac stays awake while a bee works">${ICON.coffee}Awake</button>` : ''}
    <button data-act="view" data-view="activity" title="Chats at work">${ICON.pulse}${run}<span class="w"> running</span></button><button data-act="view" data-view="autos" title="Schedules and automations that are on">${ICON.calendar}${sch}<span class="w"> scheduled</span></button><button data-act="view" data-view="hive" title="${S.agents.length} of at most ${S.max}">${ICON.hive}${S.agents.length}<span class="w"> bee${S.agents.length === 1 ? '' : 's'}</span></button>`)
  renderUse()
}

// ───────── Back and forward ─────────
const past = { list: [], at: -1, quiet: false }
const placeNow = () => (R.open && R.wide && R.cur ? 'r:' + R.cur : view === 'bee' ? 'c:' + chatId : view === 'project' ? 'p:' + projId : 'v:' + view)
const placeOk = p => { const id = p.slice(2); return p[0] === 'c' ? !!chatById(id) : p[0] === 'p' ? !!projById(id) : p[0] === 'r' ? R.rooms.some(r => r.id === id) : true }
function markPlace() {
  const p = placeNow()
  if (past.quiet || past.list[past.at] === p) return
  past.list = [...past.list.slice(0, past.at + 1), p].slice(-60); past.at = past.list.length - 1
}
async function goPlace(d) {
  let i = past.at + d
  while (past.list[i] && !placeOk(past.list[i])) i += d
  const p = past.list[i], id = p && p.slice(2)
  if (!p) return
  past.at = i; past.quiet = true
  try { if (p[0] === 'c') openBee(id); else if (p[0] === 'p') openProject(id); else if (p[0] === 'r') await openRoom(id, true); else show(id) } finally { past.quiet = false }
  renderSide()
}
let slim = !!saved('side-slim', false)          // only the bar of pages

// ───────── What a row says ─────────
let chatSeen = saved('chat-seen', {}), sqFold = saved('sq-fold', {}), beeFold = saved('bee-shut', {}), dirFold = saved('dir-fold', {})
const olderOpen = new Set()          // bees whose quiet chats are unfolded
const saveChats = () => { keep('chat-seen', chatSeen); keep('sq-fold', sqFold); keep('bee-shut', beeFold); keep('dir-fold', dirFold) }
const lastAt = a => Math.max(...allOf(a).filter(c => c.kind !== 'look').map(chatAt))
const saidIn = c => !!((c.tail || []).length || c.lastRunAt)          // whether there is anything in a chat yet
const agoShort = t => { const s = (Date.now() - t) / 1000; return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h' : s < 604800 ? Math.floor(s / 86400) + 'd' : `${new Date(t).getMonth() + 1}/${new Date(t).getDate()}` }
// One line under the name: what it waits for, what it is doing, else the newest thing said in any of its chats, else its job
const lastSaid = c => { const t = (c.tail || []).filter(Boolean); return String((c.status === 'running' ? t : t.filter(l => l[0] !== '●')).pop() || '').replace(/^[●>]\s*/, '') }
function chatLine(a) {
  const list = allOf(a).filter(c => c.kind !== 'look'), run = list.filter(c => c.status === 'running'), lim = list.find(c => c.limit && c.limit.until)
  if (list.some(c => (c.approvals || []).length)) return ['ask', 'Needs your OK']
  if (list.some(c => (c.asks || []).length)) return ['ask', 'Has a question for you']
  if (run.length) return ['run', run.length > 1 ? `Working in ${run.length} chats` : lastSaid(run[0]) || 'Working…']
  if (a.status === 'setup') return ['run', 'Setting up its repo…']
  if (lim) return ['sleep', `Usage limit${lim.limit.auto ? `, goes on ${midText(new Date(lim.limit.until))}` : ''}`]
  if (a.status === 'error') { const f = (S.feed || []).find(x => x.id === a.id && x.kind === 'error'), g = f ? gentle(f.text) : 'hit a snag'; return ['err', g[0].toUpperCase() + g.slice(1)] }
  if (a.status === 'paused') return ['pause', 'Paused']
  if (a.status === 'sleeping') return ['sleep', 'Sleeping']
  const said = lastSaid(list.filter(c => lastSaid(c) && !(a.keeper && c.kind === 'ask')).sort((x, y) => chatAt(y) - chatAt(x))[0] || a)
  return ['', said || (scheduled(a) ? schedText(a.schedule) : String(a.soul || '').split('\n').map(l => l.trim()).find(l => l && !l.startsWith('#')) || 'Nothing said yet')]
}
const chatFresh = c => c.status !== 'running' && c.lastEndAt && c.lastEndAt > (chatSeen[c.id] || 0) && (c.ctx || {}).why !== 'chat' && !c.quiet && c.kind !== 'look' && c.kind !== 'ask' && c.kind !== 'room'          // what a bee answers another one is between them
// Inside a squad a resting bee shows its part in the relay
function chatRole(a) {
  const ups = upNames(a)
  return !ups.length ? 'Goes first' : a.after && a.after.loop ? `Reviews ${ups.join(', ')}` : ups.length > 1 ? `Merges ${ups.join(' and ')}` : `After ${ups[0]}`
}

// ───────── Rows ─────────
const MARK = { run: '<i class="mk run"></i>', ask: `<i class="mk ask">${ICON.chat}</i>`, err: '<i class="mk err"></i>', pause: '<i class="mk pause"></i>', sleep: `<i class="mk sleep">${ICON.moon}</i>` }
const needPill = n => (n ? `<span class="need-n" title="${n === 1 ? 'Waits' : n + ' things wait'} for you">${n}</span>` : '')
const chevron = (act, id, open, what) => `<button class="car${open ? ' open' : ''}" data-act="${act}" data-id="${id}" data-open="${open ? 1 : 0}" title="${open ? 'Hide' : 'Show'} ${what}">${ICON.caret}</button>`
// pic, name, the line under it, and what stands at the end of the first line. kind says what a click does
const listRow = o => `<div class="rowb${o.on ? ' on' : ''}${o.fresh ? ' fresh' : ''}${o.dim ? ' dim' : ''}" role="button" tabindex="0" draggable="${!o.still}" ${o.attrs}>${o.pic}<span class="tx"><span class="l1"><b class="ell">${esc(o.name)}</b>${o.need || (o.at ? `<span class="ago">${agoShort(o.at)}</span>` : '')}</span><span class="l2"><span class="ell">${esc(o.line)}</span>${o.ideas ? `<span class="ideas" title="${plural(o.ideas, 'idea')}">${ICON.bulb}${o.ideas}</span>` : ''}</span></span>${o.car || ''}</div>`
const pic = (a, mark, size = 32) => `<span class="pic" style="--c:${esc(a.color)};width:${size}px;height:${size}px">${beeFace(a, Math.round(size * .82), a.status === 'error' ? 'sad' : ['sleeping', 'paused'].includes(a.status) ? 'sleep' : 'happy', mark === 'run' ? 'running' : a.status)}${MARK[mark] || ''}</span>`

// One of a bee's other chats. Its Home Chat has no row: that is what a click on the bee opens
function kidRow(c, here) {
  const st = agentDot(c), icon = c.plain ? engineIcon(eng(c.engine), 14) : c.kind === 'auto' ? ICON.calendar : c.kind === 'room' ? ICON.users : c.kind === 'ask' || c.kind === 'job' ? ICON.link : c.space ? ICON.branch : c.engine !== (beeOfChat(c) || c).engine ? engineIcon(eng(c.engine), 13) : ICON.chat
  return `<button class="kid${here && chatId === c.id ? ' on' : ''}${chatFresh(c) ? ' fresh' : ''}" data-act="chat" data-id="${c.id}" data-chat="${c.id}" title="${esc(chatName(c))}"><span class="ki">${icon}${st ? `<i class="${st}"></i>` : ''}</span><span class="grow ell">${esc(chatName(c))}</span>${chatAt(c) ? `<span class="ago">${agoShort(chatAt(c))}</span>` : ''}<span class="mo" data-act="chat-more" data-id="${c.id}" title="More">${ICON.more}</span></button>`
}
function chatRow(a, sub) {
  let [k, text] = chatLine(a)
  if (sub && !k) text = chatRole(a)
  if (a.staff && !k) { text = courtNow(a) || COURT[a.staff].job; if (courtBusy(a)) k = 'run' }
  const mine = chatsOf(a).filter(c => c.kind !== 'look' && !((c.kind === 'room' || (a.keeper && c.kind === 'ask')) && !chatWaits(c) && c.id !== chatId && !beeTabs.includes(c.id)))          // what it says in a group is in the group, and what other bees ask the Librarian stays out of the way
  const { rows, older } = chatRows(mine, [...beeTabs, chatId, ...mine.filter(chatFresh).map(c => c.id)])
  const here = onPage('bee') && beeId === a.id && beeFrom !== 'project', open = mine.length > 0 && !beeFold[a.id], need = waitsOf(a).length, ideas = ideasOf(a.id).length
  const kids = open ? `<div class="kids">${rows.map(c => kidRow(c, here)).join('')}${older.length ? `<button class="kid more" data-act="older" data-id="${a.id}">${olderOpen.has(a.id) ? 'Show less' : `Show ${older.length} older`}</button>${olderOpen.has(a.id) ? older.slice(0, 40).map(c => kidRow(c, here)).join('') : ''}` : ''}</div>` : ''
  return listRow({ still: !!a.staff, attrs: `data-act="bee-open" data-id="${a.id}" data-bee="${a.id}"${sub || a.staff ? '' : ` data-key="b:${a.id}"`} title="${esc(a.name)} · ${esc(STATUS[statusOf(a)] || a.status)}"`, on: here && !(open && rows.some(c => c.id === chatId)), fresh: allOf(a).some(chatFresh), dim: a.status === 'paused', pic: pic(a, k), name: a.name, line: text, need: needPill(need), at: a.staff && !allOf(a).some(saidIn) ? 0 : lastAt(a), ideas, car: mine.length ? chevron('bee-fold', a.id, open, 'its chats') : '' }) + kids
}
// The faces of several bees in the room of one picture, two by two
const faces = list => `<span class="pic many n${Math.min(list.length, 4)}">${list.slice(0, 4).map(a => beeFace(a, 14)).join('')}</span>`
function squadRow(lead) {
  const team = Team.teamOf(S.agents, lead.id), layers = Team.layersOf(S.agents, lead.id).flat(), here = onPage('bee') && team.some(m => m.id === beeId), open = sqFold[lead.id] === undefined ? here || team.some(m => statusOf(m) === 'running' || waitsOf(m).length) : !sqFold[lead.id]
  const run = team.filter(m => statusOf(m) === 'running')
  return listRow({ attrs: `data-act="sq-fold" data-id="${lead.id}" data-open="${open ? 1 : 0}" data-key="b:${lead.id}" data-squad="${lead.id}" title="${esc(squadLine(team))}"`, fresh: !open && team.some(m => allOf(m).some(chatFresh)), pic: faces(layers), name: squadNameOf(lead), line: run.length ? `${run.map(m => m.name).join(', ')} at work` : layers.map(m => m.name).join(' → '), need: needPill(open ? 0 : team.reduce((n, m) => n + waitsOf(m).length, 0)), at: Math.max(...team.map(lastAt)), car: chevron('sq-fold', lead.id, open, 'its bees') }) + (open ? `<div class="in">${layers.map(m => chatRow(m, true)).join('')}</div>` : '')
}
function roomRow(r) {
  if (R.renaming === r.id) return `<div class="rowb on" data-room="${r.id}">${roomPic(r)}<input type="text" class="rename grow" id="room-rename" maxlength="30" spellcheck="false" value="${esc(r.name)}"></div>`
  return listRow({ attrs: `data-act="room-open" data-id="${r.id}" data-room="${r.id}" data-key="r:${r.id}"`, on: R.open && R.cur === r.id, fresh: R.unread[r.id] > 0, pic: roomPic(r), name: r.name, line: r.last || [r.queen && 'Queen', ...roomBees(r).map(a => a.name)].filter(Boolean).join(', ') || 'No bees in it yet', need: needPill(roomWaits(r)), at: r.lastAt || r.createdAt })
}
const roomWaits = r => r.asks.length + seatsHere(r).filter(chatWaits).length          // what a group waits for the user with
const roomBusyNow = r => r.status === 'running' || r.pending.length || roomBusy(r).length
const roomPic = (r, still) => { const b = roomBees(r), own = queens(r), mark = still ? '' : roomWaits(r) ? MARK.ask : roomBusyNow(r) ? MARK.run : '', all = [...(r.queen ? [queenSvg(14)] : []), ...b.map(a => beeFace(a, 14))]
  if (own || all.length < 2) return `<span class="pic" style="--c:${r.queen ? '#F6C86B' : b[0] ? esc(b[0].color) : '#8c959f'}">${r.queen ? queenSvg(27) : b[0] ? beeFace(b[0], 26) : ICON.users}${mark}</span>`
  return `<span class="pic many n${Math.min(all.length, 4)}">${all.slice(0, 4).join('')}${mark}</span>` }

// ───────── The list ─────────
let sideFold = saved('side-fold', {}), listQ = null          // what the bees are filtered by; null when the field is not open
const sideHead = (k, label, tools) => { setHtml($(`#side-${k}-h`), `<button class="side-t" data-act="side-fold" data-k="${k}">${label}<span class="caret${sideFold[k] ? ' shut' : ''}">${ICON.caret}</span></button><span class="grow"></span>${tools}`); $(`#side-${k}`).hidden = !!sideFold[k] }
// Every row of the list of bees that has a place in the order: a bee or a squad
function sideItems() {
  const done = new Set(), out = []
  for (const a of S.agents) {
    if (done.has(a.id)) continue
    const team = Team.teamOf(S.agents, a.id)
    team.forEach(m => done.add(m.id))
    const lead = team[0]
    out.push({ key: 'b:' + lead.id, name: team.length > 1 ? squadNameOf(lead) : lead.name, t: Math.max(...team.map(lastAt)), hot: team.some(m => waitsOf(m).length || statusOf(m) === 'running'), team, need: team.reduce((n, m) => n + waitsOf(m).length, 0), fresh: team.some(m => allOf(m).some(chatFresh)) })
  }
  return out
}
// The groups have a list of their own below the bees; they keep the same order and pins, but go into no folder
function roomItems() {
  const out = []
  for (const r of R.rooms.filter(r => !queens(r))) out.push({ key: 'r:' + r.id, name: r.name, t: r.lastAt || r.createdAt || 0, hot: roomWaits(r) > 0 || roomBusyNow(r), room: r, need: roomWaits(r), fresh: R.unread[r.id] > 0 })
  return out
}
// The Court, in a section of its own on top: Queen, who leads every bee, also before anybody has talked to her, and those who look after the memories, the skills and the wikis.
// Under each name stands what they are for, not what was said last: that is for them to be found by
const queens = r => !!(r.main && r.queen), queenRoom = () => R.rooms.find(queens)
function renderQueen() {
  const r = queenRoom(), run = r && roomBusyNow(r), busy = r ? [...new Set([...r.pending.map(p => p.name), ...roomBusy(r).map(a => a.name)])] : []
  const line = !r ? '' : roomWaits(r) ? 'Has something for you to decide' : r.status === 'running' ? 'Thinking…' : busy.length ? `Waiting for ${busy.join(', ')}` : ''
  sideHead('queen', 'Court', r ? `<button class="ib hov" data-act="queen-more" title="Queen\'s settings">${ICON.more}</button>` : '')
  setHtml($('#side-queen'), listRow({ still: true, attrs: `data-act="queen-room"${r ? ` data-room="${r.id}"` : ''} title="Queen leads every bee: tell her what you want, and she hands out the work"`, on: !!r && R.open && R.cur === r.id, fresh: !!r && R.unread[r.id] > 0,
    pic: `<span class="pic" style="--c:#F6C86B">${queenSvg(27, 'happy', run ? 'running' : '')}${r && roomWaits(r) ? MARK.ask : run ? MARK.run : ''}</span>`, name: 'Queen', line: line || COURT.queen.job, need: needPill(r ? roomWaits(r) : 0), at: r && r.last ? r.lastAt : 0 }) + S.court.map(a => chatRow(a)).join(''))
}
let shownNow = { pinned: [], list: [] }, shownRooms = shownNow
const shownFor = key => (key.startsWith('r:') ? shownRooms : shownNow)
function renderChats() {
  if (R.renaming && $('#room-rename')) return
  if (dragRow) return          // the list holds still while something is dragged over it
  renderQueen()
  const L = S.side, items = sideItems(), by = new Map(items.map(i => [i.key, i])), q = (listQ || '').trim().toLowerCase()
  sideHead('chats', 'Bees', `<button class="ib hov" data-act="side-opt" title="Order and folding">${ICON.sliders}</button><button class="ib${listQ === null ? '' : ' on'}" data-act="side-find" title="Find a bee, group or chat">${ICON.search}</button><button class="ib" data-act="bee-add" title="New bee or folder">${ICON.plus}</button>`)
  sideHead('projects', 'Projects', `<button class="ib" data-act="project-new" title="Add a project">${ICON.plus}</button>`)
  $('#side-q').hidden = listQ === null || !!sideFold.chats
  renderProjects(); renderGroups(q)
  const row = k => { const i = by.get(k); return i.team.length > 1 ? squadRow(i.team[0]) : chatRow(i.team[0]) }
  if (q) {
    const hit = i => (i.name + ' ' + i.team.flatMap(allOf).map(c => c.name + ' ' + chatName(c)).join(' ')).toLowerCase().includes(q), got = items.filter(hit).sort((a, b) => b.t - a.t)
    return setHtml($('#side-chats'), got.map(i => row(i.key)).join('') || ($('#side-rooms').innerHTML ? '' : '<div class="side-empty">Nothing by that name</div>'))
  }
  shownNow = Side.arrange(L, items)
  const block = x => (x.folder ? folderRow(x, by) + (dirFold[x.folder.id] ? '' : `<div class="in" data-in="${x.folder.id}">${x.kids.map(k => row(k.key)).join('') || `<button class="add-in" data-act="dir-fill" data-id="${x.folder.id}">${ICON.plus}Add bees</button>`}</div>`) : row(x.key))
  setHtml($('#side-chats'), (shownNow.pinned.length ? `<div class="pin-h">Pinned</div>${shownNow.pinned.map(block).join('')}<div class="pin-h">Everything else</div>` : '') + shownNow.list.map(block).join('')
    + (S.agents.length ? '' : `<button class="add-in" data-act="hatch">${ICON.plus}New bee</button>`))
}
function renderGroups(q) {
  const items = roomItems(), by = new Map(items.map(i => [i.key, i])), row = x => roomRow(by.get(x.key).room)
  sideHead('rooms', 'Groups', `<button class="ib" data-act="group-new" title="New group">${ICON.plus}</button>`)
  if (q) return setHtml($('#side-rooms'), items.filter(i => i.name.toLowerCase().includes(q)).sort((a, b) => b.t - a.t).map(row).join(''))
  shownRooms = Side.arrange({ ...S.side, folders: [] }, items)
  setHtml($('#side-rooms'), [...shownRooms.pinned, ...shownRooms.list].map(row).join('') || `<button class="add-in" data-act="group-new">${ICON.plus}New group</button>`)
}
const renderRooms = () => renderChats()

// ───────── Folders ─────────
const DIR_ICONS = ['layers', 'folder', 'star', 'heart', 'briefcase', 'megaphone', 'globe', 'book', 'zap', 'hive', 'brain', 'terminal', 'chart', 'users', 'bulb', 'house'], DIR_COLORS = ['', '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#8b5cf6', '#ec4899']
const dirPic = (f, size = 32) => `<span class="pic dir" style="width:${size}px;height:${size}px${f.color ? `;--c:${f.color}` : ''}"${f.color ? ' data-tint' : ''}>${ICON[f.icon] || ICON.layers}</span>`
const dirById = id => S.side.folders.find(f => f.id === id)
function folderRow(x, by) {
  const f = x.folder, kids = x.kids.map(k => by.get(k.key)), shut = !!dirFold[f.id], n = kids.reduce((s, i) => s + i.team.length, 0)
  return `<div class="rowb dir${shut && kids.some(i => i.fresh) ? ' fresh' : ''}" role="button" tabindex="0" draggable="true" data-act="dir-fold" data-id="${f.id}" data-dir="${f.id}" data-key="${x.key}">${dirPic(f)}<span class="tx"><span class="l1"><b class="ell">${esc(f.name)}</b>${needPill(kids.reduce((s, i) => s + i.need, 0))}</span><span class="l2"><span class="ell">${plural(n, 'bee')}</span></span></span>${chevron('dir-fold', f.id, !shut, 'what is in it')}</div>`
}
async function saveSide(l) { if (l === S.side) return; S.side = l; renderChats(); const r = await call('sideSave', l); if (r && r.folders) S.side = r }
// One dialog for a new folder, a new name and a new icon
async function dirDialog(kind, id, keys = []) {
  const f = id ? dirById(id) : { name: '', icon: 'layers', color: '' }
  if (!f) return
  let icon = f.icon, color = f.color
  const pick = `<div class="dir-pick"${kind === 'icon' ? '' : ' hidden'}><div class="dir-colors">${DIR_COLORS.map(c => `<button type="button" data-c="${c}" style="--c:${c || 'var(--mute)'}" title="${c ? 'Use this color' : 'No color'}"><i></i></button>`).join('')}</div><div class="dir-icons">${DIR_ICONS.map(i => `<button type="button" data-ic="${i}">${ICON[i]}</button>`).join('')}</div></div>`
  const head = kind === 'new' ? 'New folder' : kind === 'icon' ? 'Change icon' : 'Rename folder', ok = kind === 'new' ? 'Create folder' : 'Save'
  const r = await popup(`<h3>${head}</h3><div class="dir-id">${kind === 'rename' ? '' : `<button type="button" class="dir-face"></button>`}${kind === 'icon' ? `<b class="ell">${esc(f.name)}</b>` : `<input type="text" name="name" class="${kind === 'new' ? 'bare' : ''}" placeholder="Folder name" maxlength="${Side.NAME}" spellcheck="false" autocomplete="off" value="${esc(f.name)}">`}</div><div class="hint err" hidden>This name is already in use.</div>${pick}<div class="acts"><span class="grow"></span><button type="button" class="btn ghost" data-v="">Cancel</button><button type="button" class="btn primary" data-v="ok">${ok}</button></div>`, d => {
    const name = d.querySelector('[name=name]'), go = d.querySelector('.btn.primary')
    const draw = () => {
      const face = d.querySelector('.dir-face'), bad = !!name && Side.taken(S.side, name.value, id)
      if (face) face.innerHTML = dirPic({ icon, color }, 40)
      d.querySelectorAll('[data-c]').forEach(b => b.classList.toggle('on', b.dataset.c === color)); d.querySelectorAll('[data-ic]').forEach(b => b.classList.toggle('on', b.dataset.ic === icon))
      d.querySelector('.hint.err').hidden = !bad; go.disabled = bad || (!!name && !name.value.trim())
    }
    d.addEventListener('input', draw)
    d.addEventListener('click', e => { const c = e.target.closest('[data-c]'), i = e.target.closest('[data-ic]'); if (c) color = c.dataset.c; if (i) icon = i.dataset.ic; if (kind === 'new' && e.target.closest('.dir-face')) d.querySelector('.dir-pick').hidden = !d.querySelector('.dir-pick').hidden; draw() })
    draw(); if (name) { name.focus(); name.select() }
  })
  if (!r || r.v !== 'ok') return
  if (kind === 'new') { const fid = crypto.randomUUID().slice(0, 12); await saveSide(Side.add(S.side, fid, { name: r.name.trim(), icon, color }, keys)); return fid }
  saveSide(Side.edit(S.side, id, kind === 'icon' ? { icon, color } : { name: r.name.trim() }))
}
// Which rows go into a folder, by ticking them
async function dirFill(id) {
  const f = dirById(id), list = sideItems().filter(i => !f.keys.includes(i.key))
  if (!list.length) return toast('Everything is in it already')
  const got = new Set()
  const r = await popup(`<h3>Add to ${esc(f.name)}</h3><div class="pick">${list.map(i => { const from = Side.folderOf(S.side, i.key); return `<label>${i.team.length > 1 ? faces(i.team) : pic(i.team[0], '', 24)}<span class="grow"><b class="ell">${esc(i.name)}</b>${from ? `<span class="sub ell">In ${esc(from.name)}</span>` : ''}</span><input type="checkbox" data-k="${i.key}"></label>` }).join('')}</div><div class="acts"><span class="grow"></span><button type="button" class="btn ghost" data-v="">Cancel</button><button type="button" class="btn primary" data-v="ok" disabled>Move</button></div>`, d => d.addEventListener('change', e => { const k = e.target.dataset.k; if (k) { if (e.target.checked) got.add(k); else got.delete(k) } const b = d.querySelector('.btn.primary'); b.disabled = !got.size; b.textContent = got.size ? `Move (${got.size})` : 'Move' }))
  if (r && r.v === 'ok') saveSide([...got].reverse().reduce((l, k) => Side.move(l, k, { folder: id }, shownNow), S.side))
}
function dirMenu(e, id) {
  const f = dirById(id), key = 'f:' + id, pinned = S.side.pins.includes(key)
  if (!f) return
  const rows = (pinned ? shownNow.pinned : shownNow.list).map(x => x.key), i = rows.indexOf(key), shift = d => saveSide(Side.move(S.side, key, { by: rows[i + d], after: d > 0 }, shownNow))
  showCtx(e, [
    pinItem(key), { label: 'New bee', icon: ICON.plus, run: () => openNew({ folder: id }) }, { label: 'Add bees…', icon: ICON.newFolder, run: () => dirFill(id) }, { label: 'Change icon…', icon: ICON.palette, run: () => dirDialog('icon', id) }, { label: 'Rename folder…', icon: ICON.edit, run: () => dirDialog('rename', id) }, '-',
    !pinned && i > 0 && { label: 'Move up', icon: ICON.up, run: () => shift(-1) }, !pinned && i < rows.length - 1 && { label: 'Move down', icon: ICON.down, run: () => shift(1) }, '-',
    { label: 'Delete folder', icon: ICON.trash, danger: true, run: () => { if (!f.keys.length || confirm(`Delete the folder ${f.name}?\n\nWhat is in it goes back to the list. No bee and no chat is deleted.`)) saveSide(Side.drop(S.side, id)) } },
  ])
}
const pinItem = key => { const on = S.side.pins.includes(key); return { label: on ? 'Unpin' : 'Pin', icon: ICON.pin, run: () => saveSide(Side.pin(S.side, key, !on)) } }
const moveItem = key => { const at = Side.folderOf(S.side, key); return { label: 'Move to folder', icon: ICON.folder, sub: [...S.side.folders.map(f => ({ label: f.name, icon: f === at ? ICON.check : ICON[f.icon] || ICON.layers, run: () => saveSide(Side.move(S.side, key, { folder: f.id }, shownNow)) })), at && { label: 'No folder', icon: ICON.x, run: () => saveSide(Side.move(S.side, key, { folder: '' }, shownNow)) }, S.side.folders.length && '-', { label: 'New folder…', icon: ICON.newFolder, run: () => dirDialog('new', '', [key]) }] } }
const keyOf = id => { const t = Team.teamOf(S.agents, id); return 'b:' + (t[0] || { id }).id }          // a bee of a squad stands where its squad does

// ───────── Dragging a row ─────────
// The middle half of a folder takes the row in, the quarters above and below put it beside. On any other row it is the upper or the lower half
let dragRow = '', dropAt = null
const dropClear = () => { document.querySelectorAll('#side-a :is(.into, .above, .below)').forEach(x => x.classList.remove('into', 'above', 'below')); dropAt = null }
document.addEventListener('dragstart', e => {
  const row = e.target.closest && e.target.closest('#side-a [data-key]')
  if (!row || listQ) return
  dragRow = row.dataset.key; closeCtx()
  e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-hive-row', dragRow)
  setTimeout(() => { row.classList.add('lift'); $('#side-out').hidden = !Side.folderOf(S.side, dragRow) })
})
document.addEventListener('dragover', e => {
  if (!dragRow || !e.target.closest) return
  const out = e.target.closest('#side-out'), over = e.target.closest('#side-a [data-key]'), row = over && shownFor(over.dataset.key) === shownFor(dragRow) ? over : null, box = e.target.closest('#side-chats [data-in]')
  $('#side-out').classList.toggle('over', !!out)
  let at = null, el = null, how = ''
  if (out) at = { folder: '' }
  else if (row && row.dataset.key !== dragRow) {
    const r = row.getBoundingClientRect(), y = (e.clientY - r.top) / r.height, dir = row.dataset.dir, inside = row.closest('[data-in]')
    if (dir && !dragRow.startsWith('f:') && y > .25 && y < .75) { at = { folder: dir }; how = 'into' }
    else if (!(inside && dragRow.startsWith('f:'))) { at = { folder: inside ? inside.dataset.in : '', by: row.dataset.key, after: y >= .5 }; how = y >= .5 ? 'below' : 'above' }
    el = row
  } else if (box && !row && !/^[fr]:/.test(dragRow) && !box.querySelector('[data-key]')) { at = { folder: box.dataset.in }; el = box; how = 'into' }
  if (at) { e.preventDefault(); e.dataTransfer.dropEffect = 'move' }
  if (el && el.classList.contains(how)) { dropAt = at; return }
  dropClear(); dropAt = at
  if (el && how) el.classList.add(how)
})
document.addEventListener('drop', e => {
  if (!dragRow || !dropAt) return
  e.preventDefault()
  const k = dragRow, at = dropAt
  dragRow = ''
  saveSide(Side.move(S.side, k, at, shownFor(k)))
})
document.addEventListener('dragend', () => { if (!dragRow && $('#side-out').hidden) return; dragRow = ''; dropClear(); $('#side-out').hidden = true; $('#side-out').classList.remove('over'); renderChats() })

// ───────── Projects ─────────
// A project, then its folders: the main one (a house) and its workspaces, each on a branch, with the bees that work there
let projRen = '', projFold = saved('proj-fold', {}), BR = {}
const loadBranches = debounce(async () => { const r = await hive.call('branches'); if (r && !r.error && JSON.stringify(r) !== JSON.stringify(BR)) { BR = r; renderProjects(); if (view === 'project') renderProject() } }, 300)
const PROJ_COLORS = ['#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#ca8a04', '#22c55e', '#14b8a6']
const projColor = p => PROJ_COLORS[[...p.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % PROJ_COLORS.length]
const projTile = (p, size = 28) => `<span class="ptile" style="--c:${projColor(p)};width:${size}px;height:${size}px;font-size:${Math.max(9, Math.round(size * .4))}px">${esc((p.name.match(/[\p{L}\p{N}]/gu) || ['·']).slice(0, 2).join('').toUpperCase())}</span>`
const agentDot = c => (chatWaits(c) ? 'ask' : c.status === 'running' ? 'run' : c.status === 'error' ? 'err' : '')
const agentChip = (c, size = 18) => `<span class="ag${onPage('bee') && chatId === c.id ? ' on' : ''}" role="button" tabindex="0" data-act="chat" data-id="${c.id}" data-chat="${c.id}" title="${esc(c.name)}${c.bee ? ' · ' + esc(chatName(c)) : ''}" style="width:${size}px;height:${size}px">${beeFace(c, size - 2)}${agentDot(c) ? `<i class="${agentDot(c)}"></i>` : ''}</span>`
const wsCard = o => `<div class="ws${o.on ? ' on' : ''}${o.fresh ? ' fresh' : ''}" role="button" tabindex="0" ${o.attrs}><span class="l1"><b class="ell">${esc(o.name)}</b>${o.house ? ICON.house : ''}<span class="grow"></span>${o.need || (o.run ? '<span class="spin"></span>' : o.at ? `<span class="ago">${agoShort(o.at)}</span>` : '')}</span>${o.bees || o.sub ? `<span class="l2">${o.bees}${o.sub ? `<span class="br ell">${esc(o.sub)}</span>` : ''}</span>` : ''}</div>`
function spaceRow(x) {
  const list = spaceChats(x), at = list[0]
  return wsCard({ attrs: `data-space="${x.id}" data-act="space-open" data-id="${x.id}" title="${esc(tilde(x.path, S.home))}"`, on: onPage('bee') && (chatById(chatId) || {}).space === x.id, fresh: list.some(chatFresh), name: x.name, sub: [x.branch !== x.name && x.branch, x.link && '#' + x.link.number].filter(Boolean).join(' · '), bees: list.slice(0, 4).map(c => agentChip(c)).join(''), need: needPill(list.filter(chatWaits).length), run: list.some(c => c.status === 'running'), at: at && chatAt(at) })
}
function renderProjects() {
  if (projRen && $('#proj-rename')) return
  loadBranches()
  const list = [...(S.projects || [])].map(p => { const bees = beesIn(p); return { p, bees, at: Math.max(p.addedAt || 0, ...bees.map(lastAt), ...talksOf(p).map(chatAt), ...spacesOf(p).flatMap(spaceChats).map(chatAt)) } }).sort((x, y) => y.at - x.at || x.p.name.localeCompare(y.p.name))
  // one that is being cloned stands on top until it is here
  const coming = (S.clones || []).map(c => `<div class="pj-g cl"><div class="pjr" title="${esc(tilde(c.dir, S.home))}">${c.err ? ICON.cloudDown : '<span class="spin"></span>'}<b class="ell grow">${esc(c.name)}</b>${c.err ? `<button class="lnk" data-act="clone-again" data-id="${c.id}">Try again</button>` : `<span class="v">${esc(c.step)}${c.pct ? ` ${c.pct}%` : ''}</span>`}<button class="ib sm" data-act="clone-drop" data-id="${c.id}" title="${c.err ? 'Take it off the list' : 'Stop'}">${ICON.x}</button></div>${c.err ? `<div class="cl-e">${esc(c.err)}</div>` : ''}</div>`).join('')
  setHtml($('#side-projects'), (list.length ? coming : '') + list.map(({ p, bees }) => {
    if (projRen === p.id) return `<div class="pjr on">${projTile(p, 16)}<input type="text" class="rename grow" id="proj-rename" maxlength="40" spellcheck="false" value="${esc(p.name)}"></div>`
    const talks = talksOf(p), { rows, older } = chatRows(talks, [...beeTabs, chatId, ...talks.filter(chatFresh).map(c => c.id)]), h = (hostOf(p) || {}).id, mine = onPage('bee')
    const here = mine && bees.some(b => b.id === beeId) && !(chatById(chatId) || {}).space, sorted = [...bees].sort((x, y) => lastAt(y) - lastAt(x)), shut = projFold[p.id], homes = bees.flatMap(b => allOf(b).filter(c => !c.space))
    return `<div class="pj-g"><div class="pjr${onPage('project') && projId === p.id ? ' on' : ''}" data-project="${p.id}"><button class="go" data-act="project-page" data-id="${p.id}" title="${esc(tilde(p.path, S.home))}">${projTile(p, 16)}<span class="ell">${esc(p.name)}</span></button><span class="tools"><button class="ib sm" data-act="proj-fold" data-id="${p.id}" title="${shut ? 'Show' : 'Hide'} its folders">${shut ? ICON.caretR : ICON.caret}</button><button class="ib sm" data-act="project-more" data-id="${p.id}" title="More">${ICON.more}</button><button class="ib sm" data-act="project-add" data-id="${p.id}" title="New chat, workspace or bee here">${ICON.plus}</button></span></div>
      ${shut ? '' : wsCard({ attrs: `data-project="${p.id}" data-act="project" data-id="${p.id}" title="Chat in the project's own folder"`, on: here, fresh: homes.some(chatFresh), name: 'Main folder', house: true, sub: BR[p.id] || (bees.length ? sorted.slice(0, 3).map(b => b.name).join(', ') : talks.length ? '' : 'No chats yet'), bees: sorted.slice(0, 4).map(b => agentChip(b)).join(''), need: needPill(homes.filter(chatWaits).length), run: homes.some(c => c.status === 'running'), at: bees.length && lastAt(sorted[0]) })
        + (talks.length ? `<div class="kids">${rows.map(c => kidRow(c, mine)).join('')}${older.length ? `<button class="kid more" data-act="older" data-id="${h}">${olderOpen.has(h) ? 'Show less' : `Show ${older.length} older`}</button>${olderOpen.has(h) ? older.slice(0, 40).map(c => kidRow(c, mine)).join('') : ''}` : ''}</div>` : '') + spacesOf(p).map(spaceRow).join('')}</div>`
  }).join('') || coming || `<button class="add-in" data-act="project-new">${ICON.plus}Add a project</button>`)
}
document.addEventListener('focusout', async e => {
  if (e.target.id !== 'proj-rename' || !projRen) return
  const id = projRen, name = e.target.value.trim(), p = projById(id)
  projRen = ''; e.target.id = ''
  if (p && name && name !== p.name) await call('projectRename', id, name)
  renderProjects()
})
document.addEventListener('keydown', e => {
  if (e.target.id === 'proj-rename' && !e.isComposing) { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.target.value = ''; e.target.blur() } }
  if (e.target.id === 'side-qi' && e.key === 'Escape') { e.stopPropagation(); SIDE_ACT['side-find']() }
})
document.addEventListener('input', e => { if (e.target.id === 'side-qi') { listQ = e.target.value; renderChats() } })

// ───────── The line between the bees and the projects ─────────
function sideSplit() {
  const line = $('#side-split'), a = $('#side-a'), set = h => { a.style.flex = h ? `0 1 ${Math.round(h)}px` : '' }
  set(sideFold.chats || sideFold.projects ? 0 : saved('side-split', 0))
  if (line._on) return
  line._on = true
  line.addEventListener('pointerdown', e => { line.setPointerCapture(e.pointerId); e.preventDefault() })
  line.addEventListener('pointermove', e => { if (line.hasPointerCapture(e.pointerId)) { const top = a.getBoundingClientRect().top, all = $('#side').getBoundingClientRect().bottom - top; line._h = Math.max(190, Math.min(all - 120, e.clientY - top)); set(line._h) } })
  line.addEventListener('lostpointercapture', () => { if (line._h) keep('side-split', line._h) })
  line.addEventListener('dblclick', () => { line._h = 0; keep('side-split', 0); set(0) })
}

const SIDE_ACT = {
  'to-chats': () => { if (R.open && R.wide) return closeRoom(); const id = [chatId, ...beeTabs].find(chatById) || (S.agents[0] || {}).id; if (id) openBee(id); else show('hive') },
  'side-hide': () => { slim = !slim; keep('side-slim', slim); $('#app').classList.toggle('slim', slim); renderSide(); window.dispatchEvent(new Event('resize')) },
  'go-back': () => goPlace(-1), 'go-fwd': () => goPlace(1),
  'rail-more': el => {
    const r = el.getBoundingClientRect(), off = VIEWS.filter(v => railOff.includes(v[0]))
    showCtx({ clientX: r.right + 6, clientY: r.top, preventDefault() {} }, [...off.map(([id, label, icon]) => ({ label, icon: ICON[icon], run: () => show(id) })), off.length && '-', { head: 'Shown in this bar' }, ...VIEWS.map(([id, label]) => ({ label, icon: railOff.includes(id) ? '' : ICON.check, run: () => { railOff = railOff.includes(id) ? railOff.filter(x => x !== id) : [...railOff, id]; keep('rail-off', railOff); renderSide() } }))])
  },
  'side-fold': el => { const k = el.dataset.k; sideFold[k] = !sideFold[k]; keep('side-fold', sideFold); sideSplit(); renderChats() },
  'side-find': () => { listQ = listQ === null ? '' : null; renderChats(); if (listQ !== null) { $('#side-qi').value = ''; $('#side-qi').focus() } },
  'side-opt': el => {
    const by = (k, label) => ({ label, icon: S.side.sort === k ? ICON.check : '', run: () => saveSide({ ...S.side, sort: k, order: k === 'manual' && !S.side.order.length ? [...shownNow.list, ...shownRooms.list].map(x => x.key) : S.side.order }) }), all = shut => { for (const a of S.agents) beeFold[a.id] = shut; saveChats(); renderChats() }
    showCtx(under(el), [{ head: 'Sort by' }, by('recent', 'Needs you, then recent'), by('name', 'Name'), by('manual', 'My own order'), '-', { label: 'Fold every bee', run: () => all(true) }, { label: 'Unfold every bee', run: () => all(false) }])
  },
  'bee-open': el => { beeFrom = ''; openBee(el.dataset.id) },
  'bee-fold': el => { beeFold[el.dataset.id] = el.dataset.open === '1'; saveChats(); renderChats() },
  'sq-fold': el => { sqFold[el.dataset.id] = el.dataset.open === '1'; saveChats(); renderChats() },
  'dir-fold': el => { dirFold[el.dataset.id] = !dirFold[el.dataset.id]; saveChats(); renderChats() },
  'dir-fill': el => dirFill(el.dataset.id), 'dir-new': () => dirDialog('new'),
  'chat-more': (el, e) => chatMenu({ clientX: e.clientX, clientY: e.clientY, preventDefault() {} }, el.dataset.id),
  'proj-fold': el => { projFold[el.dataset.id] = !projFold[el.dataset.id]; keep('proj-fold', projFold); renderProjects() },
}
