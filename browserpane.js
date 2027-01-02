// Main window: the Browser tab beside a chat. The page itself is a native view that the main process lays over #web-stage; here are the bar around it,
// where it goes, and when it has to make room for a menu
const Web = (() => {
  const known = new Map()          // chat id → what the main process last said about its browser
  let id = '', sent = '', cover = false, shot = null, srcs = null          // srcs: the user's own browsers a sign-in can be copied from
  const none = { tabs: [], cur: 0 }, st = () => known.get(id) || none, tabOf = s => s.tabs.find(t => t.n === s.cur)
  const act = async (what, arg) => { const r = await call('browserDo', id, what, arg); if (r && r.tabs) { known.set(r.id, r); paint() } }
  const host = u => { try { return new URL(u).host } catch { return '' } }
  const toChat = (chat, text) => { if (view === 'bee' && (chat === chatId || chat === splitId)) showFrame(chat, { text }); else if (chatById(chat)) openBee(chat, { text }) }

  function draw(chat) {
    const box = $('#web')
    if (!box) return
    if (!box.firstChild) {
      box.innerHTML = '<div id="web-tabs"></div><form id="web-bar"><span id="web-nav"></span><input type="text" id="web-url" placeholder="Address or search" spellcheck="false" autocomplete="off"><span id="web-more"></span></form><div id="web-say" hidden></div><div id="web-stage"></div>'
      $('#web-bar').addEventListener('submit', e => { e.preventDefault(); const v = $('#web-url').value.trim(); $('#web-url').blur(); if (v) act('go', v) })
      $('#web-url').addEventListener('focus', e => e.target.select())
      $('#web-url').addEventListener('keydown', e => { if (e.key === 'Escape') { const t = tabOf(st()); e.target.value = t ? t.url : ''; e.target.blur() } })
      box.addEventListener('click', e => {
        const b = e.target.closest('[data-web]')
        if (!b || b.disabled) return
        const k = b.dataset.web, n = +b.dataset.n || undefined
        if (k === 'menu') return menu(b)
        if (k === 'errs') return errors()
        if (k === 'tab') return act('tab').then(() => $('#web-url').focus())
        act(k, k === 'release' ? ($('#web-note') || {}).value : n)
      })
    }
    if (!srcs) { srcs = []; hive.call('browserSources').then(r => { if (Array.isArray(r)) srcs = r }).catch(() => {}) }
    if (chat !== id) { id = chat; shot = null; hive.call('browser', chat).then(r => { if (r && r.tabs) { const was = has(chat); known.set(chat, r); if (id === chat) was === has(chat) ? paint() : renderBee() } }) }
    paint(); follow()
  }
  function menu(b) {
    const r = b.getBoundingClientRect(), s = st(), t = tabOf(s), size = (k, label, icon) => ({ label, icon: (s.size || '') === k ? ICON.check : icon, run: () => act('size', k) })
    showCtx({ clientX: r.right - 210, clientY: r.bottom + 4, preventDefault() {} }, [
      { head: 'Show pages as on' }, size('', 'The size of this panel', ICON.dock), size('phone', 'A phone', ICON.phone), size('tablet', 'A tablet', ICON.window), '-',
      t && /^https?:/.test(t.url) && { label: 'Open in my browser', icon: ICON.window, run: () => act('out') }, t && t.url && { label: 'Copy address', icon: ICON.copy, run: () => navigator.clipboard.writeText(t.url) },
      t && t.url && !t.err && { label: 'Save as PDF', icon: ICON.files, run: () => act('pdf') },
      ...(t && /^https?:\/\/[^/]*[a-z]/i.test(t.url) && !t.err && srcs && srcs.length ? (from => (from.length > 1 ? [{ label: 'Sign in here as in', icon: ICON.globe, sub: from.map(x => ({ ...x, label: x.label.replace(/…$/, '') })) }] : from))(srcs.map((x, i) => ({ label: `Sign in here as in ${x.label}…`, icon: ICON.globe, run: () => borrow(i, x.label, host(t.url)) })).map(x => (srcs.length > 1 ? { ...x, label: x.label.replace('Sign in here as in ', ''), icon: '' } : x))) : []),
      s.file && { label: 'Show the last download', icon: ICON.finder, run: () => act('file') }, '-',
      { label: 'Sign out everywhere…', icon: ICON.trash, danger: true, run: () => { if (confirm('Clear the browser of all bees?\n\nEvery site you signed in to here forgets you, and its cookies and saved data are deleted. Your own browser is not touched.')) act('clear').then(() => toast('Cleared')) } }].filter(Boolean))
  }
  async function borrow(i, from, site) {
    if (!confirm(`Copy your sign-in for ${site} from ${from}?\n\nmacOS asks for your password once, to let Agent Hive read what ${from.split(' · ')[0]} keeps for this site. After that every bee can use ${site} as you. Nothing else is copied.`)) return
    const r = await hive.call('browserBorrow', id, i).catch(e => ({ err: String(e.message || e).replace(/^Error invoking remote method '[^']*': (Error: )?/, '') }))
    toast(r.err ? r.err : r.n ? `Signed in to ${r.site} as in ${r.from}` : `${from} has no sign-in for ${site}`)
  }
  // What the page logged as errors, and a way to hand them to the bee
  async function errors() {
    const chat = id, rows = await hive.call('browserLog', chat), t = tabOf(st())
    if (!Array.isArray(rows)) return
    const r = await popup(`<h3>Console of this page</h3><div class="web-log">${rows.map(x => `<div class="${x.l}"><b>${x.l === 'error' ? 'Error' : 'Warning'}</b><span>${esc(x.s)}</span>${x.at ? `<i>${esc(x.at)}</i>` : ''}</div>`).join('') || '<div class="mute">Nothing went wrong on this page.</div>'}</div><div class="acts"><button class="btn" data-v="x">Close</button>${rows.length ? '<button class="btn primary" data-v="fix">Ask the bee about these</button>' : ''}</div>`)
    if (r && r.v === 'fix') toChat(chat, `The page ${t ? t.url : ''} in your browser logs these in its console. Find out why and fix it:\n\n${rows.filter(x => x.l === 'error').concat(rows.filter(x => x.l !== 'error')).slice(0, 20).map(x => `${x.l === 'error' ? 'Error' : 'Warning'}: ${x.s}${x.at ? ` (${x.at})` : ''}`).join('\n')}\n`)
  }
  function paint() {
    if (!$('#web')) return
    const s = st(), t = tabOf(s), ib = (k, icon, title, off, on) => `<button type="button" class="ib${on ? ' on' : ''}" data-web="${k}" title="${title}"${off ? ' disabled' : ''}>${ICON[icon]}</button>`
    $('#web-tabs').hidden = s.tabs.length < 2
    setHtml($('#web-tabs'), s.tabs.map(x => `<div class="wt${x.n === s.cur ? ' on' : ''}"><button class="go" data-web="pick" data-n="${x.n}" title="${esc(x.title || x.url)}">${x.busy ? '<span class="spin"></span>' : x.icon ? `<img src="${esc(x.icon)}" alt="">` : ICON.globe}<span class="ell">${esc(x.title || host(x.url) || 'New tab')}</span></button><button class="x" data-web="close" data-n="${x.n}" title="Close">${ICON.x}</button></div>`).join(''))
    setHtml($('#web-nav'), ib('back', 'left', 'Back (⌘[)', !s.back) + ib('forward', 'right', 'Forward (⌘])', !s.fwd) + ib('reload', t && t.busy ? 'x' : 'refresh', t && t.busy ? 'Stop' : 'Reload (⌘R)', !t))
    setHtml($('#web-more'), (s.errs ? `<button type="button" class="web-errs" data-web="errs" title="The page logged errors in its console">${s.errs > 99 ? '99+' : s.errs}</button>` : '')
      + ib('point', 'target', 'Point at something on the page for the bee', !t || !t.url || !!t.err, s.picking) + ib('tab', 'plus', 'New tab (⌘T)') + (s.held || s.hand ? '' : ib('hold', 'pause', 'Take over: the bee waits until you give the browser back')) + ib('menu', 'more', 'More'))
    $('#web-bar').classList.toggle('busy', !!(t && t.busy))
    const u = $('#web-url'); if (document.activeElement !== u) u.value = t ? t.url : ''
    const say = s.hand ? `<b>Your turn.</b><span class="grow">${esc(s.hand.reason)}</span><input type="text" id="web-note" placeholder="Note, optional" maxlength="500"><button type="button" class="btn sm primary" data-web="release">Done</button>`
      : s.held ? `<span class="grow">You have the browser. The bee waits when it needs it.</span><button type="button" class="btn sm primary" data-web="release">Give it back</button>`
        : s.picking ? `<span class="grow">Click what you mean on the page. It goes into your message.</span><button type="button" class="btn sm" data-web="point">Cancel</button>`
          : s.geo || s.rules ? `<span class="grow">For testing, the bee ${[s.rules && 'blocks or answers some requests of this page itself', s.geo && `pretends to be at ${(+s.geo[0]).toFixed(2)}, ${(+s.geo[1]).toFixed(2)}`].filter(Boolean).join(' and ')}.</span><button type="button" class="btn sm" data-web="plain">Stop that</button>`
          : s.doing ? `<span class="spin"></span><span class="grow ell">${esc(s.doing)}</span>` : ''
    $('#web-say').hidden = !say; $('#web-say').className = s.hand || s.held || s.picking ? 'hand' : ''; setHtml($('#web-say'), say)
    const bee = (chatById(id) || {}).name || 'The bee'
    $('#web-stage').classList.toggle('sized', !!s.size)
    setHtml($('#web-stage'), t && t.err ? `<div class="web-none">${ICON.globe}<b>This page did not open</b><span>${esc(t.err)}</span><button class="btn sm" data-web="reload">Try again</button></div>`
      : t && t.url ? (shot ? `<img class="web-shot" src="${shot.src}" style="left:${shot.x}px;top:${shot.y}px;width:${shot.w}px;height:${shot.h}px" alt="">` : '')
        : `<div class="web-none">${ICON.globe}<b>${esc(bee)}'s browser</b><span>Ask it to look something up or to try out what it built, or type an address yourself. Sign in to a site here once and every bee can use it.</span></div>`)
  }

  // ───────── Where the page goes ─────────
  // Asked again and again while the tab is open: a banner appears, a menu opens over it. For a moment after the user did something, and while its place
  // changes size, with every frame, so that the page does not trail behind
  let timer = null, busy = false, until = 0, seen = null
  const chase = () => { look(); if (performance.now() < until) requestAnimationFrame(chase) }
  const soon = () => { if (!timer) return; const on = performance.now() < until; until = performance.now() + 400; if (!on) requestAnimationFrame(chase) }
  const sized = new ResizeObserver(soon)
  for (const k of ['pointerdown', 'pointerup', 'keydown', 'contextmenu']) document.addEventListener(k, soon, true)
  function follow() {
    if (!timer) timer = setInterval(look, 80)
    const el = $('#web-stage')
    if (el !== seen) { if (seen) sized.unobserve(seen); if (el) sized.observe(el); seen = el }
    look()
  }
  async function look() {
    if (busy) return
    const el = $('#web-stage'), on = !!el && el.offsetParent !== null && view === 'bee' && beeTab === 'browser' && panelOn() && document.visibilityState !== 'hidden', r = on ? el.getBoundingClientRect() : null
    let over = false
    if (r) for (let i = 0; i < 6 && !over; i++) for (let k = 0; k < 6 && !over; k++) { const e = document.elementFromPoint(r.left + 3 + (r.width - 6) * i / 5, r.top + 3 + (r.height - 6) * k / 5); over = !!e && !el.contains(e) }
    const now = r ? [id, r.x, r.y, r.width, r.height, over].join() : ''
    if (now !== sent) {
      sent = now; busy = true
      const got = await hive.call('browserView', r ? id : '', r && { x: r.x, y: r.y, width: r.width, height: r.height }, over).catch(() => null)
      busy = false
      if (over && !cover) shot = got && got.src ? { src: got.src, x: got.x / got.z - r.x, y: got.y / got.z - r.y, w: got.width / got.z, h: got.height / got.z } : null; else if (!over) shot = null
      if (over !== cover || shot) { cover = over; paint() }
    }
    if (!on && !el) { clearInterval(timer); timer = null }
  }
  const has = c => (known.get(c) || none).tabs.some(t => t.url)
  hive.on('browser', s => {
    const was = known.get(s.id) || none, had = has(s.id)
    known.set(s.id, s)
    // the first page a bee opens in the chat in front comes into view by itself; so does a request to take over
    if (view === 'bee' && s.id === chatId && panelOn() && beeTab !== 'browser' && soulEdit === null && !memEdit && ((!was.tabs.length && s.tabs.length && s.doing) || (!was.hand && s.hand))) { beeTab = 'browser'; return renderBee() }
    if (s.id === id) had === has(s.id) ? paint() : renderBee()          // the panel is wide only while there is a page to show
  })
  hive.on('browser-say', d => toChat(d.id, d.text))
  hive.on('browser-key', d => { if (d.id !== id || !$('#web-url')) return; if (d.key === 't') act('tab').then(() => $('#web-url').focus()); else { window.focus(); $('#web-url').focus() } })
  return { draw, has }
})()
