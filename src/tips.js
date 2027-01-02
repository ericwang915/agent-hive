// What a button does, shown soon after the pointer rests on it: most of them are only an icon, and the system takes its time with a title.
// The title is taken off while it is shown here, and put back when the pointer leaves
'use strict'
;(() => {
  let on = null, text = '', timer = null, gone = null, shownAt = 0, named = false, used = ''
  const words = el => { const c = el.cloneNode(true); c.querySelectorAll('svg').forEach(x => x.remove()); return c.textContent.trim() }
  const tip = document.createElement('div')
  tip.id = 'tip'; tip.setAttribute('role', 'tooltip'); tip.popover = 'manual'          // above an open dialog too
  const watch = new MutationObserver(() => { const t = on && on.getAttribute('title'); if (t) { text = t; on.removeAttribute('title'); if (tip.matches(':popover-open')) draw() } })
  function draw() {
    tip.textContent = text
    if (!tip.matches(':popover-open')) tip.showPopover()
    const r = on.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, side = on.closest('#rail')
    let x = side ? r.right + 8 : r.left + r.width / 2 - w / 2, y = side ? r.top + r.height / 2 - h / 2 : r.bottom + 6
    if (!side && y + h > innerHeight - 6) y = r.top - h - 6
    tip.style.left = Math.round(Math.max(6, Math.min(innerWidth - w - 6, x))) + 'px'; tip.style.top = Math.round(Math.max(6, y)) + 'px'
  }
  function hide() {
    clearTimeout(timer); clearInterval(gone)
    if (tip.matches(':popover-open')) { tip.hidePopover(); shownAt = Date.now() }
    if (!on) return
    watch.disconnect()
    if (!on.getAttribute('title')) on.setAttribute('title', text)
    if (named) on.removeAttribute('aria-label')
    on = null
  }
  document.addEventListener('pointerover', e => {
    const el = e.target instanceof Element ? e.target.closest('[title]') : null
    if (on && on.contains(e.target) && (!el || el === on || el.contains(on))) return
    hide()
    if (!el || !el.getAttribute('title') || e.pointerType === 'touch') return
    on = el; text = el.getAttribute('title')
    const bare = !words(el)          // only an icon: its name is all there is to go by
    named = bare && !el.hasAttribute('aria-label')
    if (named) el.setAttribute('aria-label', text)
    el.removeAttribute('title'); watch.observe(el, { attributes: true, attributeFilter: ['title'] })
    if (text !== used) used = ''          // what was just clicked is known, also when it is drawn anew under the pointer
    if (!used) timer = setTimeout(() => { if (on && on.isConnected) draw() }, Date.now() - shownAt < 400 ? 60 : bare ? 350 : 800)
    gone = setInterval(() => { if (on && !on.isConnected) hide() }, 500)          // redrawn under the pointer
  })
  document.addEventListener('pointerdown', () => { used = on ? text : '' }, true)
  for (const [k, where] of [['pointerdown', document], ['keydown', document], ['scroll', document], ['blur', window]]) where.addEventListener(k, hide, true)
  document.addEventListener('pointerleave', hide)
  document.body.append(tip)
})()
