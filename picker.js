// The model menu of a chat: every agent CLI on this Mac down the side, its models, and how hard the model thinks. A click picks and leaves the menu open,
// so that the level can be set; Enter, or a click on what is picked already, is the end of it
'use strict'

const menu = $('#model-menu'), pillBtn = $('#model-pill')
// What the user picked shows at once; what the app knows follows. want: picked, and not yet confirmed
let want = null, mp = null                                // mp: the open menu {tab, q, lit, rows}
const runs = () => want || { engine: A.engine, model: A.model || '', effort: A.effort || '', ultra: !!A.ultra }
const sameRun = (a, b) => ['engine', 'model', 'effort', 'ultra'].every(k => a[k] === b[k])
const engOf = id => S.engines.find(e => e.id === id) || { id, label: id, models: [], template: null }
const rowsFor = e => (e._rows = e._rows || (e.noModel || e.template !== null ? [] : modelRows(e)))      // a new list comes as new objects
const atNow = () => { const r = runs(), e = engOf(r.engine); return { e, r, ...modelAt(e, rowsFor(e), r.model, r.effort) } }
const atWork = () => ['running', 'paused', 'sleeping', 'setup'].includes(A.status)

function drawPill() {
  if (want && sameRun(want, { engine: A.engine, model: A.model || '', effort: A.effort || '', ultra: !!A.ultra })) want = null
  const { e, r, row, level } = atNow(), own = e.template !== null, l = level || (row && row.usual) || ''
  const text = own || e.noModel ? esc(e.label) : esc(row ? row.name : e.label), lev = r.ultra ? 'Ultracode' : levelName(l)
  const h = `${engineIcon(e, 14)}<span class="ell">${text}${lev && !own ? ` <span class="m">${esc(lev)}</span>` : ''}</span>${ICON.caret}`
  if (pillBtn._h !== h) { pillBtn._h = h; pillBtn.innerHTML = h }
  pillBtn.title = own ? `${e.label}: its command line is in the bee's settings` : [`${e.label}${row ? ', ' + row.name : ''}${r.model || e.noModel ? '' : ' (its default)'}`, l && `${levelName(l)} effort`, r.ultra && 'Ultracode'].filter(Boolean).join(' · ')
  if (mp) { drawChecks(); drawDock() }
}
let saving = 0
async function pick(next) {
  const o = { ...runs(), ...next }
  if (sameRun(o, runs())) return true
  want = o; saving++; drawPill()
  const ok = await call('setModel', ID, o).then(r => r !== null, () => false)
  saving--
  if (!ok && want === o) { want = null; drawPill() }
  else if (ok && A.status === 'running' && !pick._told) { pick._told = true; toast('From the next round on') }
  return ok
}
// A row, at a level (from the search "opus high") or at the one the chat is on now
function pickRow(x, close) {
  const now = atNow(), r = x.row, lvl = x.level || now.level, other = x.e.id !== now.r.engine
  if (other && atWork()) return toast('It is still at work. Another agent can take over after this round')
  let to
  if (!r) to = { engine: x.e.id, model: '', effort: '', ultra: false }          // as the CLI does it by itself
  else if (r.vars) { const l = nearLevel(r.levels, lvl || 'medium'); to = { engine: x.e.id, model: r.vars[l], effort: '', ultra: false } }
  else to = { engine: x.e.id, model: r.id, effort: nearLevel(r.levels, x.level || (now.row && now.row.vars ? now.level : now.r.effort)), ultra: now.r.ultra && !!r.ultra }
  const done = sameRun({ ...now.r, ...to }, now.r)
  pick(to)
  if (close || done) return toggleModelMenu(false, true)
  if (other) { mp.tab = x.e.id; mp.q = ''; $('#mp-q').value = ''; drawRail(); drawList(true) }
}
const typedModel = async m => { if (await pick({ model: m.trim() })) toast(`Model: ${modelName(eng(), m.trim())}`) }
function typedEffort(s) {
  const l = s.trim().toLowerCase(), { row } = atNow(), all = row ? row.levels : []
  if (!l) return toggleModelMenu(true)
  if (!all.includes(l)) return toast(all.length ? `One of: ${all.join(', ')}` : 'This model has no levels to choose from', 'err')
  setLevel(l); toast(`Effort: ${levelName(l)}`)
}
function setLevel(l) { const { row, r } = atNow(); if (row) pick(row.vars ? { model: row.vars[l] } : { model: r.model, effort: l }) }

// ───────── The menu ─────────
function toggleModelMenu(open = menu.hidden, back) {
  if (!open) { if (!menu.hidden) { menu.hidden = true; mp = null; pillBtn.classList.remove('on'); if (back) input.focus() } return }
  if (typeof togglePermMenu === 'function') togglePermMenu(false)
  const r = runs(), tabs = S.engines.filter(e => (e.installed && !e.custom && e.template === null) || e.id === r.engine)
  mp = { tab: r.engine, q: '', lit: 0, rows: [], tabs }
  menu.innerHTML = `<div class="mp-top">${ICON.search}<input type="text" id="mp-q" placeholder="Search ${tabs.length > 1 ? 'all ' : ''}models" spellcheck="false" autocomplete="off" role="combobox" aria-controls="mp-list" aria-expanded="true"><button class="btn sm icon ghost" id="mp-new" title="Ask the agents for their models again">${ICON.refresh}</button></div>
    <div class="mp-mid"><div id="mp-rail"></div><div id="mp-list" role="listbox"></div></div><div id="mp-dock"></div>`
  menu.hidden = false; pillBtn.classList.add('on')
  menu.style.left = 'auto'; menu.style.right = Math.max(8, $('#foot').clientWidth - comp.offsetLeft - pillBtn.offsetLeft - pillBtn.offsetWidth - 8) + 'px'
  const under = menu.getBoundingClientRect().left
  if (under < 8) menu.style.right = parseFloat(menu.style.right) + under - 8 + 'px'          // a narrow window: pull the menu back inside it
  drawRail(); drawList(true); drawDock(true)
  $('#mp-q').focus()
  hive.call('models', 12 * 3600000).catch(() => {})       // a CLI that was updated since may have new ones: they come as news
}
function menuNews() {
  if (!mp) return
  const k = (mp.rows[mp.lit] || {}).key
  mp.tabs = S.engines.filter(e => mp.tabs.some(t => t.id === e.id) || (e.installed && !e.custom && e.template === null))
  drawRail(); drawList(false, k); drawDock(true)
}
function drawRail() {
  const el = $('#mp-rail')
  el.hidden = mp.tabs.length < 2
  el.innerHTML = mp.tabs.map(e => `<button data-tab="${esc(e.id)}" class="${!mp.q && mp.tab === e.id ? 'on' : ''}" title="${esc(e.label)}" tabindex="-1">${engineIcon(e, 16)}</button>`).join('')
}
// What is listed: the models of the agent in front, or of all of them when something is typed. "opus high" finds Opus, and picks it at that level
function listed() {
  const words = mp.q.toLowerCase().split(/\s+/).filter(Boolean), out = []
  const of = e => rowsFor(e).map(row => ({ e, row, key: `${e.id}:${row.id}` }))
  if (!words.length) {
    const e = engOf(mp.tab), now = atNow(), here = now.r.engine === e.id, all = of(e), olds = all.filter(x => x.row.old), isCur = x => here && now.row && x.row.id === now.row.id && !!now.r.model
    if (e.noModel || e.template !== null) return [{ e, row: null, key: e.id + ':', label: e.label, sub: e.noModel ? 'The model comes from its own settings' : 'Its command line is in the bee\'s settings' }]
    out.push({ e, row: null, key: e.id + ':', label: 'Default model', sub: e.def ? modelName(e, e.def) : '' })
    if (here && now.row && now.row.own) out.push({ e, row: now.row, key: `${e.id}:${now.row.id}` })
    const fams = new Set(all.map(x => x.row.fam)), main = all.filter(x => !x.row.old || (!mp.old && isCur(x)))
    if (fams.size > 1) for (const f of fams) { const xs = main.filter(x => x.row.fam === f); if (xs.length) out.push({ head: f }, ...xs) }
    else out.push(...main)
    if (olds.length) out.push({ key: 'older', fold: true, label: mp.old ? 'Fewer' : 'Older models' }, ...(mp.old ? olds : []))
    return out
  }
  const first = [engOf(mp.tab), ...mp.tabs.filter(e => e.id !== mp.tab)]
  for (const e of first) {
    const xs = []
    for (const x of of(e)) {
      const t = `${x.row.name} ${x.row.id} ${e.label}`.toLowerCase(), left = words.filter(w => !t.includes(w))
      if (!left.length) xs.push(x)
      else if (left.length === 1 && left.length < words.length) { const l = x.row.levels.find(l => l.startsWith(left[0])); if (l && left[0].length > 1) xs.push({ ...x, key: x.key + ':' + l, level: l, sub: levelName(l) }) }
    }
    if (xs.length) out.push(...(mp.tabs.length > 1 ? [{ head: e.label }] : []), ...xs)
  }
  const e = engOf(mp.tab), q = mp.q.trim()
  if (!out.length && !e.noModel && e.template === null && /^[\w.:/[\]=,-]+$/.test(q) && !q.startsWith('-')) out.push({ e, row: { id: q, name: q, levels: [], fam: '', own: true }, key: 'typed', label: `Use “${q}”`, sub: e.label })
  return out
}
const isOn = x => { const now = atNow(); return !x.head && !x.fold && x.key !== 'typed' && x.e.id === now.r.engine && (x.row ? !!now.r.model && !!now.row && x.row.id === now.row.id && (!x.level || x.level === (now.level || now.row.usual)) : !now.r.model) }
function drawList(toCur, key) {
  const el = $('#mp-list'), top = el.scrollTop, all = listed(), work = atWork(), cur = runs().engine
  mp.rows = all.filter(x => !x.head)
  let i = -1
  el.innerHTML = all.map(x => {
    if (x.head) return `<div class="mp-h">${esc(x.head)}</div>`
    i++
    if (x.fold) return `<button class="mp-r fold" data-i="${i}" tabindex="-1"><span class="ell">${x.label}</span>${ICON.caret}</button>`
    return `<button class="mp-r${work && x.e.id !== cur ? ' no' : ''}" data-i="${i}" role="option" tabindex="-1" title="${esc(x.row ? x.row.vars ? x.row.name : x.row.id : x.label)}"><span class="ell">${esc(x.label || x.row.name)}</span>${x.sub ? `<span class="sub">${esc(x.sub)}</span>` : ''}<span class="ck">${ICON.check}</span></button>`
  }).join('') || '<div class="mp-none">Nothing matches</div>'
  el.classList.toggle('open', !!mp.old)
  const at = key ? mp.rows.findIndex(x => x.key === key) : mp.q ? 0 : mp.rows.findIndex(isOn)
  drawChecks()
  if (!toCur) el.scrollTop = top; else el.scrollTop = 0
  light(at < 0 ? 0 : at, toCur)
}
function drawChecks() {
  for (const b of $('#mp-list').querySelectorAll('.mp-r')) { const x = mp.rows[b.dataset.i], on = !!x && isOn(x); b.classList.toggle('on', on); if (!x || !x.fold) b.setAttribute('aria-selected', on) }
}
function light(i, show) {
  mp.lit = i
  const el = $('#mp-list'), was = el.querySelector('.lit'), b = el.querySelector(`[data-i="${i}"]`)
  if (was !== b) { if (was) was.classList.remove('lit'); if (b) b.classList.add('lit') }
  if (show && b) b.scrollIntoView({ block: 'nearest' })
}
function choose(i, close) {
  const x = mp.rows[i]
  if (!x) return
  light(i)
  if (x.fold) { mp.old = !mp.old; drawList(false, 'older'); if (mp.old) { const b = $('#mp-list .fold'); $('#mp-list').scrollTop = b.offsetTop - 2 } return }
  if (x.key === 'typed') { pickRow(x, true); return }
  pickRow(x, close)
}

// ───────── How hard it thinks ─────────
// The thumb glides to its level and can be dragged; the level is set when it is let go
function drawDock(anew) {
  const el = $('#mp-dock'), now = atNow(), here = mp.q || mp.tab === now.r.engine
  if (!here) {
    const e = engOf(mp.tab), t = atWork() ? 'It is at work. Another agent can take over after this round' : `${e.label} starts anew here and is told what was said so far`
    if (el._k !== t) { el._k = t; el.innerHTML = `<span class="mp-note">${esc(t)}</span>` }
    return
  }
  const row = now.row, levels = row ? row.levels : [], k = JSON.stringify([row && row.id, levels, row && row.ultra])
  if (anew || el._k !== k) {
    el._k = k
    el.innerHTML = levels.length > 1 ? `<span class="mp-lv"></span><div class="eff" role="slider" tabindex="0" aria-label="How hard it thinks" aria-valuemin="0" aria-valuemax="${levels.length - 1}"><i class="tr"><i class="gl"><i class="fi"></i></i></i>${levels.map((_, i) => `<i class="st" style="left:calc(11px + ${i / (levels.length - 1)} * (100% - 22px))"></i>`).join('')}<i class="gl"><i class="th"></i></i></div>${row.ultra ? '<button class="mp-ultra" title="It may set many agents of its own to work on what you ask. That takes longer and uses much more of your plan">Ultracode</button>' : ''}`
      : `<span class="mp-note">${row || !now.e.noModel ? 'This model has no levels to choose from' : 'The model comes from its own settings'}</span>`
  }
  if (levels.length < 2) return
  const i = levels.indexOf(now.level || row.usual)
  if (!drag) place(i < 0 ? null : i / (levels.length - 1), i < 0 ? 'Default' : levelName(levels[i]), i)
  const u = el.querySelector('.mp-ultra')
  if (u) { u.classList.toggle('on', now.r.ultra); u.setAttribute('aria-pressed', now.r.ultra) }
}
function place(f, name, i) {
  const s = $('#mp-dock .eff'), lv = $('#mp-dock .mp-lv')
  if (lv.textContent !== name) lv.textContent = name
  s.classList.toggle('unset', f === null)
  for (const g of s.querySelectorAll('.gl')) g.style.transform = `translateX(${(f || 0) * 100}%)`
  s.querySelectorAll('.st').forEach((n, k, all) => n.classList.toggle('in', f !== null && k / (all.length - 1) <= f + 0.001))
  s.setAttribute('aria-valuenow', Math.max(0, i)); s.setAttribute('aria-valuetext', name)
}
let drag = null
const pointAt = e => { const b = $('#mp-dock .eff').getBoundingClientRect(), n = atNow().row.levels.length - 1, f = Math.min(1, Math.max(0, (e.clientX - b.left - 11) / (b.width - 22))); return { f, i: Math.round(f * n), n } }
menu.addEventListener('pointerdown', e => {
  const s = e.target.closest('.eff')
  if (!s || e.button) return
  e.preventDefault(); s.focus({ preventScroll: true })
  try { s.setPointerCapture(e.pointerId) } catch {}
  drag = { x: e.clientX, id: e.pointerId, moved: false }
  const p = pointAt(e); place(p.i / p.n, levelName(atNow().row.levels[p.i]), p.i)
})
menu.addEventListener('pointermove', e => {
  if (drag && drag.id === e.pointerId) {
    if (!drag.moved && Math.abs(e.clientX - drag.x) < 3) return
    drag.moved = true; $('#mp-dock .eff').classList.add('drag')
    const p = pointAt(e)
    return place(p.f, levelName(atNow().row.levels[p.i]), p.i)
  }
  // The row under the pointer lights up when the pointer moves, not when the list moves under it
  if (!mp || (e.clientX === mp.x && e.clientY === mp.y)) return
  mp.x = e.clientX; mp.y = e.clientY
  const b = e.target.closest('.mp-r')
  if (b && +b.dataset.i !== mp.lit) light(+b.dataset.i)
})
const letGo = (e, keep) => {
  if (!drag || drag.id !== e.pointerId) return
  drag = null
  const s = $('#mp-dock .eff')
  if (!s) return
  s.classList.remove('drag')
  if (keep) setLevel(atNow().row.levels[pointAt(e).i])
  if (mp) drawDock()
}
menu.addEventListener('pointerup', e => letGo(e, true))
menu.addEventListener('pointercancel', e => letGo(e, false))
menu.addEventListener('lostpointercapture', e => letGo(e, false))

// ───────── Pointer and keys ─────────
pillBtn.addEventListener('click', e => { e.stopPropagation(); toggleModelMenu() })
menu.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault() })      // typing stays in the search box
menu.addEventListener('click', e => {
  e.stopPropagation()
  const b = e.target.closest('button')
  if (!b || !mp) return
  if (b.dataset.i) return choose(+b.dataset.i, false)
  if (b.dataset.tab) { mp.tab = b.dataset.tab; mp.q = ''; mp.old = false; $('#mp-q').value = ''; drawRail(); drawList(true); return drawDock() }
  if (b.id === 'mp-new') { b.classList.add('busy'); return void hive.call('models', 0).catch(() => toast('The agents did not answer', 'err')).finally(() => b.classList.remove('busy')) }
  if (b.classList.contains('mp-ultra')) pick({ ultra: !runs().ultra })
})
menu.addEventListener('input', e => { if (e.target.id === 'mp-q') { mp.q = e.target.value; drawRail(); drawList(true); drawDock() } })
menu.addEventListener('keydown', e => {
  if (e.isComposing || !mp) return
  const k = e.key, s = e.target.closest('.eff'), step = d => { light((mp.lit + d + mp.rows.length) % mp.rows.length, true) }
  if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!mp.q) return toggleModelMenu(false, true); mp.q = $('#mp-q').value = ''; drawRail(); drawList(true); drawDock(); return $('#mp-q').focus() }
  if (s && k !== 'Tab') {
    const { row, level } = atNow(), at = row.levels.indexOf(level || row.usual), n = row.levels.length - 1
    const to = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, Home: 0, End: n }[k]
    if (to !== undefined) { e.preventDefault(); return setLevel(row.levels[Math.min(n, Math.max(0, to))]) }
    if (k === 'Enter') { e.preventDefault(); return toggleModelMenu(false, true) }
    return
  }
  if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); if (mp.rows.length) step(k === 'ArrowDown' ? 1 : -1) }
  else if (k === 'Enter' && e.target.id === 'mp-q') { e.preventDefault(); if (!e.repeat) choose(mp.lit, true) }
})
window.addEventListener('blur', () => toggleModelMenu(false))      // a click elsewhere in the window, outside this chat
