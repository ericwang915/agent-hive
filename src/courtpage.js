// Main window: the Court, who look after the hive. What the rows of Dreamer, Gardener and the Librarian say, the panel beside a chat with one of them, and their menu.
// What each of them is for stands in COURT (common.js), what they do in court.js and keeper.js
'use strict'

const COURT_IC = { dreamer: 'moon', gardener: 'sprout', keeper: 'book' }
const COURT_PAGE = { dreamer: 'memory', gardener: 'skills', keeper: 'wiki' }, COURT_OF = { dreamer: 'memories', gardener: 'skills', keeper: 'wikis' }
const courtBee = k => S.court.find(a => a.staff === k)
// At work by itself: over the new chats, or with a source for a wiki
const courtBusy = a => (a.staff === 'keeper' ? !!WK.now : (S.nightBusy || []).includes(a.staff))
const courtNow = a => (a.staff === 'keeper' ? keeperLine() : courtBusy(a) ? 'Reading the new chats' : a.clear ? `${plural(a.clear, 'skill')} could be cleared out` : '')

// What it does at night, and what came of it the last time
function nightSec(k) {
  const n = G.night[k], l = n.last, busy = (S.nightBusy || []).includes(k)
  const many = l ? l.changed.length : 0, came = !l ? '' : many ? `${k === 'gardener' ? plural(many, 'skill') : many === 1 ? '1 memory' : many + ' memories'} changed` : 'nothing new'
  return sec('At night', `<label class="pr">${ICON.clock}<span class="t">Reads the new chats at</span><input type="time" data-night="${k}" value="${esc(n.time)}"></label>`
    + (busy ? prow('<span class="spin"></span>', 'Reading the new chats', '') : l ? prow(ICON.check, 'Last time', `${esc(whenText(new Date(l.t)) || '')} · ${came}`) : '')
    + (l && l.summary ? `<div class="mute pad">${esc(l.summary)}</div>` : ''), busy ? '' : `<button class="lnk" data-act="night-now" data-k="${k}">Run now</button>`)
}
const memCount = k => { const n = ((G.layers || {})[k] || { on: [] }).on.length; return n ? plural(n, 'line') : 'empty' }
function courtKeeps(a) {
  const all = `<button class="lnk" data-act="view" data-view="${COURT_PAGE[a.staff]}">${a.staff === 'dreamer' ? 'All memories' : 'All skills'}</button>`
  if (a.staff === 'dreamer') return sec('The memories', prow(ICON.hive, 'Shared memory', memCount('hive'), 'data-act="court-mem" data-k="hive"') + S.agents.map(b => prow(beeFace(b, 16), esc(b.name), memCount(b.id), `data-act="court-mem" data-k="${b.id}"`)).join(''), all)
  return (G.clear.length ? sec('Could be cleared out', G.clear.map(x => prow(ICON.sprout, esc(x.name), esc(CLEAR[x.kind]), `data-act="view" data-view="skills" title="${esc(x.why)}"`)).join('')) : '')
    + sec('The skills', G.skills.map(s => prow(ICON.sprout, esc(s.name), esc(usedText(s)), `data-act="skill-edit" data-n="${esc(s.name)}" title="${esc(scopeText(s))}"`)).join('') || '<div class="mute pad">None yet</div>', all)
}
// Says what it is for and a few things to begin with. An empty chat says that itself
function courtHome(a) {
  const c = COURT[a.staff], waits = waitsOf(a).filter(x => x.id !== chatId && x.id !== splitId), line = a.keeper ? keeperLine() : ''
  return (waits.length ? sec('Needs you', waits.map(askCard).join('')) : '')
    + (saidIn(chatById(chatId) || a) ? sec('What it does', `<div class="say">${esc(c.what(a.name))}</div>${courtCan(a.staff)}`) + sec('Try', c.ask.map(t => prow(ICON.chat, esc(t.trim()), '', `data-act="court-ask" data-t="${esc(t)}" title="${esc(t.trim())}"`)).join('')) : '')
    + (line ? sec('In progress', prow(WK.now ? '<span class="spin"></span>' : ICON.clock, esc(line), '', 'data-act="view" data-view="wiki"')) : '')
    + (a.keeper ? beeWiki(a) : G ? nightSec(a.staff) + courtKeeps(a) : '')
}
const courtMenu = (e, a) => showCtx(e, [
  { label: 'New chat', icon: ICON.plus, run: () => newChat(a.id) }, { label: `Open the ${COURT_OF[a.staff]}`, icon: ICON[COURT_IC[a.staff]], run: () => show(COURT_PAGE[a.staff]) }, { label: 'Open in its own window', icon: ICON.window, run: () => call('openWindow', a.id) }, '-',
  { label: 'Rename…', icon: ICON.edit, run: async () => { const n = await askText(`Rename ${a.name}`, a.name, 24); if (n && n !== a.name) call('beeRename', a.id, n) } }, { label: 'Change look…', icon: ICON.smile, run: () => changeLook(a.id) },
  { label: a.mute ? 'Unmute notifications' : 'Mute notifications', icon: a.mute ? ICON.bell : ICON.mute, run: () => call('mute', a.id, !a.mute) },
])
// ───────── The Skills page ─────────
// Rows: the skills that could go, all of them with how often they are used, and the ones put away. An opened row shows the whole text
const CLEAR = { unused: 'Nobody uses it', duplicate: 'There twice', outdated: 'Out of date', plain: 'Bees know it anyway' }
let whyOpen = ''                                           // the suggestion that is open
const usedText = s => { const n = s.use ? s.use.n : 0; return n ? `Used ${n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'}` : 'Not used yet' }
const usedSub = s => (!s.use ? '' : s.use.n ? whenText(new Date(s.use.last)) : s.use.given ? `${plural(s.use.given, 'session')} had it` : '')
const two = (cls, a, b, title = '') => `<span class="${cls}"${title ? ` title="${esc(title)}"` : ''}><span class="ell">${a}</span>${b ? `<span class="ell faint">${b}</span>` : ''}</span>`
const skMain = (act, n, name, sub, title = '') => `<button class="main" data-act="${act}" data-n="${esc(n)}"${title ? ` title="${esc(title)}"` : ''}><span class="t">${ICON.sprout}</span><span class="grow"><b class="ell">${name}</b><span class="sub ell">${sub}</span></span></button>`
const skBtn = (act, n, label) => `<button class="btn sm" data-act="${act}" data-n="${esc(n)}">${label}</button>`
function clearRow(x) {
  const s = G.skills.find(k => k.name === x.name), open = whyOpen === x.name, why = esc((x.into ? `Says the same as ${x.into}. ` : '') + x.why)
  return `<div class="au sku${open ? ' open' : ''}"><div class="au-h">${skMain('skill-why', x.name, esc(x.name), why, open ? '' : 'Show the whole skill')}<span class="nx">${esc(CLEAR[x.kind])}</span>${skBtn('skill-keep', x.name, 'Keep')}${skBtn('skill-away', x.name, 'Put away')}</div>
    ${open && s ? `<div class="au-b">${s.description ? `<p class="why">${esc(s.description)}</p>` : ''}<div class="body md">${renderMd(s.body)}</div></div>` : ''}</div>`
}
function skillPageRow(s) {
  const open = skillOpen.has(s.name), fresh = s.use && s.use.fresh
  return `<div class="au sku${open ? ' open' : ''}"><div class="au-h">${skMain('skill-open', s.name, esc(s.name) + (fresh ? '<i class="tagn" title="Gardener wrote it, and no bee has used it yet">New</i>' : ''), esc(s.description) || 'No description')}
    ${two('nx', esc(scopeText(s)), s.linked ? 'and Claude Code' : '', scopeText(s))}${two('us', usedText(s), usedSub(s))}${skBtn('skill-edit', s.name, 'Edit')}<button class="btn sm icon ghost" data-act="skill-more" data-n="${esc(s.name)}" title="More">${ICON.more}</button></div>
    ${open ? `<div class="au-b"><div class="body md">${renderMd(s.body)}</div></div>` : ''}</div>`
}
const awayRow = x => `<div class="au sku"><div class="au-h"><span class="main"><span class="t">${ICON.sprout}</span><span class="grow"><b class="ell">${esc(x.name)}</b><span class="sub ell" title="${esc(x.why || x.description)}">${esc(x.why || x.description)}</span></span></span><span class="nx">${esc(whenText(new Date(x.t)))}</span>${skBtn('skill-back', x.name, 'Bring back')}<button class="btn sm icon ghost danger" data-act="skill-away-drop" data-n="${esc(x.name)}" title="Delete for good">${ICON.trash}</button></div></div>`
function skillsPage() {
  const list = [...G.skills].sort((x, y) => !!x.scope - !!y.scope), cap = (t, sub = '') => `<h2 class="au-cap">${t}${sub ? `<span>${sub}</span>` : ''}</h2>`
  return `<div class="page-head"><div class="grow"><h1 class="round">Skills</h1></div>
      <button class="btn" data-act="open-garden" data-k="skills">${ICON.folder}Folder</button><button class="btn primary" data-act="skill-new">${ICON.plus}New</button></div>
    ${nightHtml('gardener')}
    ${G.clear.length ? `${cap('Could be cleared out', 'It is up to you. What is put away can be brought back.')}<div class="aus">${G.clear.map(clearRow).join('')}</div>${cap('All skills')}` : ''}
    ${list.length ? `<div class="aus">${list.map(skillPageRow).join('')}</div>` : '<div class="guide">No skills yet</div>'}
    ${G.away.length ? `${cap('Put away', 'No bee gets these.')}<div class="aus">${G.away.map(awayRow).join('')}</div>` : ''}${setupHtml()}`
}
function skillMenu(el, name) {
  const s = G.skills.find(x => x.name === name), r = el.getBoundingClientRect(), did = async (p, text) => { if (await p) toast(text) }
  if (!s) return
  showCtx({ clientX: r.right - 190, clientY: r.bottom + 4, preventDefault() {} }, [
    !s.scope && { label: s.linked ? 'Remove from Claude Code' : 'Install in Claude Code', icon: ICON.link, run: () => did(call('linkSkill', name, !s.linked), s.linked ? 'Removed from Claude Code' : 'Installed in Claude Code') },
    { label: 'Put away', icon: ICON.archive, run: () => putAway(name) }, '-',
    { label: 'Delete…', icon: ICON.trash, danger: true, run: () => { if (confirm(`Delete ${name} for good?`)) did(call('deleteSkill', name), 'Deleted') } },
  ])
}
const skillDo = async (ch, name, text) => { if (await call(ch, name)) toast(text) }
const putAway = name => skillDo('skillAway', name, 'Put away. You find it at the end of this page')

const COURT_ACT = {
  'skill-why': el => { whyOpen = whyOpen === el.dataset.n ? '' : el.dataset.n; renderGarden() },
  'skill-keep': el => skillDo('skillKeep', el.dataset.n, 'Kept'),
  'skill-away': el => putAway(el.dataset.n),
  'skill-back': el => skillDo('skillBack', el.dataset.n, 'Brought back'),
  'skill-away-drop': el => { if (confirm(`Delete ${el.dataset.n} for good?`)) skillDo('skillAwayDrop', el.dataset.n, 'Deleted') },
  'skill-more': el => skillMenu(el, el.dataset.n),
  'court-chat': el => { const a = courtBee(el.dataset.k); if (a) openLast(a.id) },
  'court-ask': el => openBee(chatId, { text: el.dataset.t }),
  'court-mem': el => { memAt = el.dataset.k; memQ = ''; if ($('#mem-q')) $('#mem-q').value = ''; show('memory') },
}
