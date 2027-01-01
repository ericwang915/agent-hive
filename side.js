// The order of the sidebar: folders, pins, and the bees and groups. Used by the page and by the main process.
// A key names one row: b:<bee id> (for a squad, the bee that leads it), r:<group id> or f:<folder id>
(function (root, make) { if (typeof module !== 'undefined' && module.exports) module.exports = make(); else root.Side = make() })(typeof self !== 'undefined' ? self : this, () => {
  const SORTS = ['recent', 'name', 'manual'], NAME = 55, MAX = 100
  const nameKey = s => String(s || '').trim().normalize('NFKC').toLowerCase()
  const strs = (x, ok) => [...new Set((Array.isArray(x) ? x : []).filter(k => typeof k === 'string' && ok(k)))]

  // Whatever was saved → a layout that holds together: every key once, folders with an id and a name. has(key) says whether a bee or group still exists
  function clean(x, has = () => true) {
    x = x && typeof x === 'object' ? x : {}
    const ids = new Set(), used = new Set(), row = k => /^[br]:./.test(k) && has(k)
    const folders = (Array.isArray(x.folders) ? x.folders : []).slice(0, MAX).filter(f => f && typeof f.id === 'string' && /^[\w-]{1,40}$/.test(f.id) && !ids.has(f.id) && String(f.name || '').trim() && ids.add(f.id)).map(f => ({
      id: f.id, name: String(f.name).trim().slice(0, NAME), icon: String(f.icon || 'layers').slice(0, 24), color: /^#[0-9a-f]{6}$/i.test(f.color) ? f.color : '',
      keys: strs(f.keys, row).filter(k => !used.has(k) && used.add(k)),
    }))
    return {
      sort: SORTS.includes(x.sort) ? x.sort : 'recent', folders,
      order: strs(x.order, k => (k.startsWith('f:') ? ids.has(k.slice(2)) : row(k) && !used.has(k))),
      pins: strs(x.pins, k => (k.startsWith('f:') ? ids.has(k.slice(2)) : row(k))),
    }
  }
  const folderOf = (l, key) => l.folders.find(f => f.keys.includes(key))
  const taken = (l, name, but) => l.folders.some(f => f.id !== but && nameKey(f.name) === nameKey(name))

  // items: [{key, name, t, hot}] → {pinned, list}; a row is {key} or {key, folder, kids}. New rows and folders stand on top until they are moved
  function arrange(l, items) {
    const by = new Map(items.map(i => [i.key, i])), rank = keys => new Map(keys.map((k, i) => [k, i]))
    const smart = (a, b) => (b.hot ? 1 : 0) - (a.hot ? 1 : 0) || b.t - a.t, named = (a, b) => a.name.localeCompare(b.name)
    const sorted = (list, keys) => {
      if (l.sort === 'name') return list.sort(named)
      if (l.sort === 'recent') return list.sort(smart)
      const at = rank(keys)
      return list.sort((a, b) => (at.has(a.key) ? at.get(a.key) : -1) - (at.has(b.key) ? at.get(b.key) : -1) || smart(a, b))
    }
    const filed = new Set(l.folders.flatMap(f => f.keys)), pins = new Set(l.pins)
    const fold = f => ({ key: 'f:' + f.id, folder: f, kids: sorted(f.keys.filter(k => by.has(k) && !pins.has(k)).map(k => by.get(k)), f.keys).map(i => ({ key: i.key })) })
    const folders = l.folders.filter(f => !pins.has('f:' + f.id)).map(fold), loose = sorted(items.filter(i => !filed.has(i.key) && !pins.has(i.key)), l.order).map(i => ({ key: i.key }))
    let list = [...folders, ...loose]
    if (l.sort === 'manual') { const at = rank(l.order), old = rank(list.map(x => x.key)); list = list.sort((a, b) => (at.has(a.key) ? at.get(a.key) : -1) - (at.has(b.key) ? at.get(b.key) : -1) || old.get(a.key) - old.get(b.key)) }
    const pinned = l.pins.map(k => (k.startsWith('f:') ? l.folders.filter(f => 'f:' + f.id === k).map(fold)[0] : by.has(k) && { key: k })).filter(Boolean)
    return { pinned, list }
  }

  // Put a row somewhere: {folder: id or ''} for into or out of a folder, and {by: key, after} for beside another row. shown is arrange() as it stands:
  // a place beside a row only means something in the user's own order, so the order on screen becomes that one first
  function move(l, key, to, shown) {
    const f = to.folder ? l.folders.find(x => x.id === to.folder) : null
    if ((to.folder && !f) || (f && key.startsWith('f:')) || key === to.by) return l
    let n = { ...l, folders: l.folders.map(x => ({ ...x, keys: [...x.keys] })), order: [...l.order], pins: [...l.pins] }
    if (to.by && n.sort !== 'manual' && shown) {
      const seen = new Map(shown.list.filter(x => x.kids).map(x => [x.key.slice(2), x.kids.map(k => k.key)]))
      n.sort = 'manual'; n.order = shown.list.map(x => x.key)
      for (const x of n.folders) { const s = seen.get(x.id) || []; x.keys = [...s, ...x.keys.filter(k => !s.includes(k))] }
    } else if (n.sort === 'manual' && shown) n.order = shown.list.map(x => x.key)
    n.order = [...n.order, ...l.order.filter(k => !n.order.includes(k))]          // shown is one list of the sidebar: the places in the other one stay
    for (const x of n.folders) x.keys = x.keys.filter(k => k !== key)
    n.order = n.order.filter(k => k !== key); n.pins = n.pins.filter(k => k !== key)
    const list = f ? n.folders.find(x => x.id === f.id).keys : n.order, i = to.by ? list.indexOf(to.by) : -1
    if (i >= 0) list.splice(i + (to.after ? 1 : 0), 0, key); else list.unshift(key)
    return n
  }
  const add = (l, id, o, keys = []) => { const n = { ...l, folders: [{ id, name: o.name, icon: o.icon || 'layers', color: o.color || '', keys: [] }, ...l.folders], order: ['f:' + id, ...l.order] }; return keys.reduce((x, k) => move(x, k, { folder: id }), n) }
  const edit = (l, id, o) => ({ ...l, folders: l.folders.map(f => (f.id === id ? { ...f, ...o } : f)) })
  // What was in it goes back to the list, in its place
  function drop(l, id) {
    const f = l.folders.find(x => x.id === id), k = 'f:' + id
    if (!f) return l
    const i = l.order.indexOf(k), order = l.order.filter(x => x !== k)
    order.splice(i < 0 ? 0 : i, 0, ...f.keys)
    return { ...l, folders: l.folders.filter(x => x !== f), order, pins: l.pins.filter(x => x !== k) }
  }
  const pin = (l, key, on) => ({ ...l, pins: on ? [...l.pins.filter(k => k !== key), key] : l.pins.filter(k => k !== key) })
  return { SORTS, NAME, clean, folderOf, taken, arrange, move, add, edit, drop, pin }
})
