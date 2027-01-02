// Main window: the Court, who look after the hive. What the rows of Dreamer, Gardener and the Librarian say, the panel beside a chat with one of them, and their menu.
// What each of them is for stands in COURT (common.js), what they do in court.js and keeper.js
'use strict'

const COURT_IC = { dreamer: 'moon', gardener: 'sprout', keeper: 'book' }
const COURT_PAGE = { dreamer: 'memory', gardener: 'skills', keeper: 'wiki' }, COURT_OF = { dreamer: 'memories', gardener: 'skills', keeper: 'wikis' }
const courtBee = k => S.court.find(a => a.staff === k)
// At work by itself: over the new chats, or with a source for a wiki
const courtBusy = a => (a.staff === 'keeper' ? !!WK.now : (S.nightBusy || []).includes(a.staff))
const courtNow = a => (a.staff === 'keeper' ? keeperLine() : courtBusy(a) ? 'Reading the new chats' : '')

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
  return sec('The skills', G.skills.map(s => prow(ICON.sprout, esc(s.name), esc(scopeText(s)), `data-act="skill-edit" data-n="${esc(s.name)}"`)).join('') || '<div class="mute pad">None yet</div>', all)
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
const COURT_ACT = {
  'court-chat': el => { const a = courtBee(el.dataset.k); if (a) openLast(a.id) },
  'court-ask': el => openBee(chatId, { text: el.dataset.t }),
  'court-mem': el => { memAt = el.dataset.k; memQ = ''; if ($('#mem-q')) $('#mem-q').value = ''; show('memory') },
}
