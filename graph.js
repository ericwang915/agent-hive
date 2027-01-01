// The pages of a wiki as a picture: what is linked with what, which pages everything hangs on, what stands alone and what is missing. Laid out here and
// drawn on a canvas. The same pages always give the same picture: places start from the names, and a page that comes in later finds its own without
// moving the others about. It stands still; only what is dragged moves, and what hangs on it
'use strict'

const GRAPH = (() => {
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296 }
  // nodes: [{id, r, x, y}], edges: [[from, to]] by position in nodes. Links pull, everything else pushes, and a light pull to the middle keeps it together
  function settle(nodes, edges, rounds, heat = 1, held = -1) {
    const n = nodes.length, deg = new Array(n).fill(0), cool = (.02 / heat) ** (1 / rounds)
    for (const [a, b] of edges) { deg[a]++; deg[b]++ }
    for (const p of nodes) { p.vx = 0; p.vy = 0 }
    for (let k = 0, t = heat; k < rounds; k++, t *= cool) {
      for (const [a, b] of edges) {
        const p = nodes[a], q = nodes[b], dx = q.x + q.vx - p.x - p.vx || .01, dy = q.y + q.vy - p.y - p.vy || .01, d = Math.hypot(dx, dy), want = 46 + p.r + q.r
        const f = (d - want) / d * t / Math.min(deg[a], deg[b]), share = deg[a] / (deg[a] + deg[b])
        q.vx -= dx * f * share; q.vy -= dy * f * share; p.vx += dx * f * (1 - share); p.vy += dy * f * (1 - share)
      }
      for (let i = 0; i < n; i++) {
        const p = nodes[i]
        for (let j = i + 1; j < n; j++) {
          const q = nodes[j], dx = q.x - p.x, dy = q.y - p.y, d2 = Math.max(dx * dx + dy * dy, 30)
          if (d2 > 160000) continue
          const near = p.r + q.r + 16, f = 300 * t / d2 + (d2 < near * near ? (near - Math.sqrt(d2)) / Math.sqrt(d2) * .35 : 0)
          p.vx -= dx * f; p.vy -= dy * f; q.vx += dx * f; q.vy += dy * f
        }
        const pull = deg[i] ? t : t * 2.5                  // what stands alone is kept near, or it would make the rest small
        p.vx -= p.x * .035 * pull; p.vy -= p.y * .075 * pull          // the picture is wider than high, as the place it is shown in
      }
      for (let i = 0; i < n; i++) { const p = nodes[i]; if (i === held) { p.vx = p.vy = 0; continue } p.vx *= .6; p.vy *= .6; p.x += p.vx; p.y += p.vy }
    }
    return nodes
  }
  // Places that are known stay; a new one starts beside something it is linked with. → whether anything had to be laid out
  function place(nodes, edges, known) {
    const fresh = nodes.filter(p => !known.has(p.id)), side = 26 * Math.sqrt(nodes.length)
    for (const p of nodes) { const at = known.get(p.id); if (at) { p.x = at.x; p.y = at.y } }
    if (!fresh.length) return false
    const first = fresh.length > nodes.length / 2
    nodes.forEach((p, i) => {
      if (known.has(p.id) && !first) return
      const a = hash(p.id) * Math.PI * 2, b = hash(p.id + '.'), to = !first && edges.map(([x, y]) => (x === i ? y : y === i ? x : -1)).find(j => j >= 0 && known.has(nodes[j].id))
      const from = to >= 0 && to !== false ? nodes[to] : { x: 0, y: 0 }, far = first ? side * Math.sqrt(b) : 50
      p.x = from.x + Math.cos(a) * far; p.y = from.y + Math.sin(a) * far
    })
    const many = nodes.length > 350 ? 90 : nodes.length > 150 ? 160 : 300
    settle(nodes, edges, first ? many : Math.round(many / 3), first ? 1 : .25)
    return true
  }

  const kept = new Map()                                  // by wiki: where everything stood, and how it was looked at
  let on = null                                           // the one on the page
  const css = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim()
  const short = s => { let n = 0, i = 0; for (const c of s) { n += c.codePointAt(0) > 0x2e80 ? 1.8 : 1; if (n > 26) return s.slice(0, i).trim() + '…'; i += c.length } return s }

  function fit(g) {
    const b = g.nodes.reduce((m, p) => ({ l: Math.min(m.l, p.x - p.r), r: Math.max(m.r, p.x + p.r), t: Math.min(m.t, p.y - p.r), b: Math.max(m.b, p.y + p.r) }), { l: 1e9, r: -1e9, t: 1e9, b: -1e9 })
    const k = Math.max(.12, Math.min(1.5, (g.w - 130) / Math.max(1, b.r - b.l), (g.h - 74) / Math.max(1, b.b - b.t)))
    g.view = { k, x: g.w / 2 - (b.l + b.r) / 2 * k, y: (g.h - 14) / 2 - (b.t + b.b) / 2 * k, auto: true }
  }
  // One mark for each kind: the colour says it, and so does the shape
  function shape(c, kind, x, y, r) {
    c.beginPath()
    if (kind === 'overview') for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12) }
    else if (kind === 'comparison') { const q = r * 1.25; c.moveTo(x, y - q); c.lineTo(x + q, y); c.lineTo(x, y + q); c.lineTo(x - q, y) }
    else if (kind === 'summary') c.roundRect(x - r * .88, y - r * .88, r * 1.76, r * 1.76, Math.min(3, r / 2))
    else c.arc(x, y, r, 0, Math.PI * 2)
    c.closePath()
  }
  function draw(g) {
    const { c, view: v } = g, dpr = devicePixelRatio || 1, col = g.col, lit = g.over >= 0 ? g.near[g.over] : g.mark, dim = i => !!lit && !lit.has(i), many = g.edges.length > 250
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, g.w, g.h)
    const at = g.nodes.map(p => ({ x: p.x * v.k + v.x, y: p.y * v.k + v.y, r: Math.max(2.5, p.r * (v.k < 1 ? v.k ** .8 : Math.min(1.25, Math.sqrt(v.k)))) }))
    for (const [a, b] of g.edges) {
      const hot = g.over >= 0 && (a === g.over || b === g.over), gap = g.nodes[a].kind === 'gap' || g.nodes[b].kind === 'gap'
      c.globalAlpha = lit && !hot ? .25 : many && !hot ? .55 : 1; c.strokeStyle = hot ? col.mute : col.edge; c.lineWidth = hot ? 1.5 : 1; c.setLineDash(gap ? [3, 3] : [])
      c.beginPath(); c.moveTo(at[a].x, at[a].y); c.lineTo(at[b].x, at[b].y); c.stroke()
    }
    g.nodes.forEach((p, i) => {
      const { x, y, r } = at[i], hollow = p.kind === 'gap'
      c.globalAlpha = 1; shape(c, p.kind, x, y, r); c.setLineDash([]); c.fillStyle = col.bg; c.strokeStyle = col.bg; c.lineWidth = 4; c.stroke(); c.fill()
      c.globalAlpha = dim(i) ? .22 : 1
      if (hollow) { c.setLineDash([3, 2.5]); c.strokeStyle = col.mute; c.lineWidth = 1.5; c.stroke(); c.setLineDash([]) } else { c.fillStyle = col[p.kind]; c.fill() }
      if (i === g.over) { shape(c, p.kind, x, y, r + 4); c.strokeStyle = hollow ? col.mute : col[p.kind]; c.lineWidth = 1.5; c.stroke() }
    })
    // Names: what most hangs on first, and only where there is room. The ten main pages have theirs even in a crowd
    c.font = `500 12px ${col.sans}`; c.textBaseline = 'middle'; c.textAlign = 'left'; c.lineJoin = 'round'
    const taken = at.map(p => [p.x - p.r - 1, p.y - p.r - 1, p.x + p.r + 1, p.y + p.r + 1]), order = g.nodes.map((p, i) => i).sort((a, b) => (b === g.over) - (a === g.over) || (lit ? lit.has(b) - lit.has(a) : 0) || g.nodes[b].w - g.nodes[a].w)
    let left = Math.max(16, g.w * g.h / 9000), main = many ? 10 : 0
    for (const i of order) {
      const p = g.nodes[i], { x, y, r } = at[i]
      if (x < -60 || x > g.w + 60 || y < -20 || y > g.h + 20 || (p.kind === 'source' && v.k < 1.1 && !(lit && lit.has(i)))) continue
      if (left-- < 0 && !(lit && lit.has(i))) continue
      const top = main-- > 0
      if (!p.tw) { p.name = short(p.title); p.tw = c.measureText(p.name).width }
      const w = p.tw, spot = [[x - w / 2, y + r + 10], [x + r + 6, y], [x - r - 6 - w, y], [x - w / 2, y - r - 10]].find(([l, m]) => { const b = [l - 3, m - 7, l + w + 3, m + 7]; return l > 2 && l + w < g.w - 2 && m > 8 && m < g.h - 8 && !taken.some((t, j) => j !== i && !(top && j < g.nodes.length) && b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]) }) || (i === g.over ? [x - w / 2, y + r + 10] : null)
      if (!spot) continue
      taken.push([spot[0] - 3, spot[1] - 7, spot[0] + w + 3, spot[1] + 7])
      c.globalAlpha = dim(i) ? .3 : 1; c.strokeStyle = col.bg; c.lineWidth = 4; c.strokeText(p.name, ...spot); c.fillStyle = i === g.over ? col.ink : p.kind === 'gap' ? col.mute : col.ink2; c.fillText(p.name, ...spot)
    }
    c.globalAlpha = 1
  }
  const again = g => { if (!g.due) { g.due = true; requestAnimationFrame(() => { g.due = false; if (on === g) draw(g) }) } }
  const colours = g => { g.col = { bg: css('--bg'), ink: css('--ink'), ink2: css('--ink2'), mute: css('--mute'), edge: css('--g-edge'), sans: css('--sans'), source: css('--faint'), summary: css('--g-summary'), concept: css('--g-concept'), entity: css('--g-entity'), comparison: css('--g-comparison'), overview: css('--g-overview') } }
  function size(g) {
    const r = g.el.getBoundingClientRect(), dpr = devicePixelRatio || 1
    if (!r.width || (r.width === g.w && r.height === g.h && g.dpr === dpr)) return
    const was = g.w ? [r.width - g.w, r.height - g.h] : [0, 0]
    Object.assign(g, { w: r.width, h: r.height, dpr }); g.el.width = Math.round(r.width * dpr); g.el.height = Math.round(r.height * dpr)
    if (g.view && !g.view.auto) { g.view.x += was[0] / 2; g.view.y += was[1] / 2 } else fit(g)
    draw(g)
  }
  const hit = (g, x, y) => { let best = -1, far = 1e9; g.nodes.forEach((p, i) => { const d = Math.hypot(p.x * g.view.k + g.view.x - x, p.y * g.view.k + g.view.y - y), r = Math.max(11, p.r * g.view.k + 5); if (d < r && d < far) { best = i; far = d } }); return best }
  function zoom(g, by, x = g.w / 2, y = g.h / 2) { const v = g.view, k = Math.max(.12, Math.min(4, v.k * by)), f = k / v.k; g.view = { k, x: x - (x - v.x) * f, y: y - (y - v.y) * f }; kept.get(g.key).view = g.view; again(g) }
  function tip(g) {
    const t = g.tip, p = g.nodes[g.over]
    t.hidden = !p || !!g.drag
    if (t.hidden) return
    t.replaceChildren(); const b = document.createElement('b'), s = document.createElement('span'), i = document.createElement('i')
    b.textContent = p.title; s.textContent = p.about || ''; i.textContent = p.more; t.append(b, ...(p.about ? [s] : []), i)
    // in a corner, so it does not cover what the page is linked with
    const away = p.x * g.view.k + g.view.x < 300 && p.y * g.view.k + g.view.y < 130
    t.style.left = away ? '' : '10px'; t.style.right = away ? '10px' : ''
  }
  function listen(g) {
    const el = g.el, pos = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    const over = i => { if (i !== g.over) { g.over = i; el.style.cursor = i >= 0 ? 'pointer' : 'grab'; tip(g); again(g) } }
    el.onpointerdown = e => { if (e.button) return; const [x, y] = pos(e); g.drag = { x, y, i: hit(g, x, y), vx: g.view.x, vy: g.view.y, far: false }; el.setPointerCapture(e.pointerId) }
    el.onpointermove = e => {
      const [x, y] = pos(e), d = g.drag
      if (!d) return over(hit(g, x, y))
      if (!d.far && Math.hypot(x - d.x, y - d.y) < 4) return
      if (!d.far) { d.far = true; g.tip.hidden = true; el.style.cursor = 'grabbing' }
      if (d.i < 0) { g.view = { k: g.view.k, x: d.vx + x - d.x, y: d.vy + y - d.y }; kept.get(g.key).view = g.view }
      else { const p = g.nodes[d.i]; p.x = (x - g.view.x) / g.view.k; p.y = (y - g.view.y) / g.view.k; g.view = { ...g.view, auto: false }; if (!g.due) settle(g.nodes, g.edges, 3, .12, d.i) }
      again(g)
    }
    el.onpointerup = e => { const d = g.drag, [x, y] = pos(e); g.drag = null; if (!d) return; if (!d.far) { const i = hit(g, x, y); if (i >= 0 && i === d.i) return g.open(g.nodes[i]) } else if (d.i >= 0) for (const p of g.nodes) kept.get(g.key).at.set(p.id, { x: p.x, y: p.y }); g.over = -2; over(hit(g, x, y)) }
    el.onpointercancel = () => { g.drag = null }
    el.onpointerleave = () => { if (!g.drag) over(-1) }
    el.ondblclick = e => { const [x, y] = pos(e); if (hit(g, x, y) < 0) { kept.get(g.key).view = null; fit(g); again(g) } }
    el.onwheel = e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const [x, y] = pos(e); zoom(g, Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * .01), x, y); g.tip.hidden = true }          // pinch, or ⌘ and scroll; scrolling alone moves the page
  }
  // o: {key, sig, nodes: [{id, kind, title, about, more}], edges: [[id, id]], open}. tip: the box for what is under the pointer
  function show(el, tipEl, o) {
    if (on && on.el === el && on.sig === o.sig) return
    if (on) on.watch.disconnect()
    const k = kept.get(o.key) || { at: new Map(), view: null }, num = new Map(o.nodes.map((p, i) => [p.id, i])), edges = o.edges.map(([a, b]) => [num.get(a), num.get(b)]), near = o.nodes.map((p, i) => new Set([i]))
    for (const [a, b] of edges) { near[a].add(b); near[b].add(a) }
    const nodes = o.nodes.map((p, i) => { const w = near[i].size - 1; return { ...p, w: w + (p.kind === 'overview' ? 1000 : p.kind === 'gap' ? -.5 : p.kind === 'source' ? -1000 : 0), r: p.kind === 'source' ? 3.5 : p.kind === 'gap' ? 6 : Math.min(17, 5.5 + 2 * Math.sqrt(w)) } })
    if (place(nodes, edges, k.at) && k.view && nodes.length < 40) k.view = null
    k.at = new Map(nodes.map(p => [p.id, { x: p.x, y: p.y }])); kept.set(o.key, k)
    const g = on = { el, tip: tipEl, key: o.key, sig: o.sig, nodes, edges, near, open: o.open, c: el.getContext('2d'), over: -1, mark: null, view: k.view, w: 0, h: 0 }
    tipEl.hidden = true; el.style.cursor = 'grab'; colours(g); listen(g); size(g)
    g.watch = new ResizeObserver(() => size(g)); g.watch.observe(el)
  }
  if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (on) { colours(on); again(on) } })
  return {
    settle, place, show,
    off: () => { if (on) { on.watch.disconnect(); on = null } },
    zoom: by => on && zoom(on, by), fit: () => { if (on) { kept.get(on.key).view = null; fit(on); again(on) } },
    mark: ids => { if (on) { on.mark = ids && ids.length ? new Set(on.nodes.map((p, i) => (ids.includes(p.id) ? i : -1)).filter(i => i >= 0)) : null; again(on) } },
    at: id => { const p = on && on.nodes.find(x => x.id === id); return p ? { x: p.x * on.view.k + on.view.x, y: p.y * on.view.k + on.view.y } : null },
  }
})()
if (typeof module !== 'undefined') module.exports = GRAPH
