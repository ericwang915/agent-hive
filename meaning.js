// Search by meaning: the model on this Mac (Bekko, MIT), its one download, its process (embed.js) and the vectors of the wikis. Off until the user
// turns it on. What is in a wiki goes to this process and into a hidden folder of the wiki, nowhere else. main.js hands in what it owns, through keeper.js (h)
'use strict'
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const R = require('./search')

const REV = 'c721113d59a1d91b447450324f51c4b3332c924a', NAME = 'bekko-a8m-' + REV.slice(0, 7), DIM = 384
const FILES = [
  { name: 'tokenizer_config.json', from: 'tokenizer_config.json', size: 46634, sha: '2ee40d1066ac855e1ea38ac422dbe1f3ddf84c9d415e79272adce569668f3de4' },
  { name: 'tokenizer.json', from: 'tokenizer.json', size: 34363442, sha: '8bd47075711f75a143d1b78e01a41cc65c1c591b00d3cfeffc23db07adce1392' },
  { name: 'model.onnx', from: 'onnx/model.onnx', size: 130099079, sha: '96d8cc6199e96357b21b2fb12f6d7ffd2d4abc7b182fe94b5468fbd6dc819af7' },
]
const IDLE = 3 * 60000, STALL = 45000, TOTAL = FILES.reduce((n, f) => n + f.size, 0)

module.exports = h => {
  const dir = () => path.join(h.data(), 'models', NAME), at = f => path.join(dir(), f), sizeOf = f => { try { return fs.statSync(f).size } catch { return 0 } }
  const have = () => FILES.every(f => sizeOf(at(f.name)) === f.size)
  let getting = null, got = 0, err = '', left = 0          // getting: what stops the download
  const on = () => h.on() && !getting && have()
  const status = () => ({ on: on(), have: have(), getting: !!getting, got, total: TOTAL, err, left })
  let told = 0
  const tell = now => { if (now || Date.now() - told > 250) { told = Date.now(); h.tell(status()) } }

  // ───────── The one download ─────────
  const sha = f => new Promise((ok, no) => { const s = crypto.createHash('sha256'); fs.createReadStream(f).on('data', d => s.update(d)).on('end', () => ok(s.digest('hex'))).on('error', no) })
  async function one(f, stop, before) {
    const to = at(f.name), part = to + '.part'
    if (sizeOf(to) === f.size) return
    let has = sizeOf(part)
    if (has >= f.size) { fs.rmSync(part, { force: true }); has = 0 }
    let timer = null
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(new Error('The download stands still')), STALL) }
    alive()
    try {
      const r = await h.fetch(`${process.env.HF_ENDPOINT || 'https://huggingface.co'}/hotchpotch/bekko-embedding-v1-a8m/resolve/${REV}/${f.from}`, { signal: stop.signal, headers: has ? { range: `bytes=${has}-` } : {} })
      if (!r.ok) throw new Error(`The server answered with an error (${r.status})`)
      if (r.status !== 206) has = 0                        // it starts again from the beginning
      const fd = fs.openSync(part, has ? 'a' : 'w'), rd = r.body.getReader()
      try { for (;;) { const { done, value } = await rd.read(); if (done) break; alive(); fs.writeSync(fd, value); has += value.length; got = before + has; tell(); if (has > f.size) throw new Error('The file is not the one it should be') } } finally { fs.closeSync(fd) }
    } finally { clearTimeout(timer) }
    if (has !== f.size) throw new Error('The download broke off')
    if (await sha(part) !== f.sha) { fs.rmSync(part, { force: true }); throw new Error('The file is not the one it should be') }
    fs.renameSync(part, to)
  }
  async function get() {
    if (getting) return
    const stop = getting = new AbortController()
    err = ''; got = 0; tell(true)
    try {
      fs.mkdirSync(dir(), { recursive: true })
      let before = 0
      for (const f of FILES) { await one(f, stop, before); before += f.size; got = before }
    } catch (e) { const why = (stop.signal.reason && stop.signal.reason.message) || e.message; err = stop.off ? '' : /ENOSPC/.test(why) ? 'There is not enough room on this Mac' : /fetch|net::|network|ENOTFOUND|ECONN/i.test(why) ? (got ? 'The connection to huggingface.co broke off' : 'huggingface.co could not be reached') : why }
    getting = null; tell(true)
    if (on()) tend()
  }
  const cancel = () => { if (getting) { getting.off = true; getting.abort() } }
  function remove() {                                      // the model and everything made with it
    cancel(); close()
    fs.rmSync(path.join(h.data(), 'models'), { recursive: true, force: true })
    for (const w of h.wikis()) fs.rmSync(path.join(h.dir(w), '.search'), { recursive: true, force: true })
    shelves.clear(); err = ''; tell(true)
  }

  // ───────── Its process ─────────
  let child = null, idle = null, n = 0
  const waits = new Map()
  function close() { clearTimeout(idle); const c = child; child = null; if (c) try { c.kill() } catch {} ; for (const w of waits.values()) w.no(new Error('closed')); waits.clear() }
  function ask(texts) {
    if (!child) {
      const c = child = h.fork(path.join(__dirname, 'embed.js'), dir())
      c.on('message', ({ id, vecs, err: e }) => { const w = waits.get(id); if (!w) return; waits.delete(id); if (e) w.no(new Error(e)); else w.ok(vecs) })
      c.on('exit', () => { if (child === c) { child = null; for (const w of waits.values()) w.no(new Error('The search process ended')); waits.clear() } })
    }
    clearTimeout(idle); idle = setTimeout(close, IDLE)
    return new Promise((ok, no) => { const id = ++n; waits.set(id, { ok, no }); child.postMessage({ id, texts }) })
  }
  const wake = () => { if (on() && !child) ask(['.']).catch(() => {}) }
  // A question as a vector, or null when it is off or takes longer than the asker can wait. The first one after a while loads the model, a few seconds
  async function vec(text, wait = 15000) {
    if (!on()) return null
    let t = null
    try { return await Promise.race([ask([String(text).slice(0, 2000)]).then(v => v[0]), new Promise(ok => { t = setTimeout(() => ok(null), wait) })]) } catch (e) { if (e.message !== 'closed') { err = 'Search by meaning did not start: ' + e.message; tell(true) } return null } finally { clearTimeout(t) }
  }

  // ───────── The vectors of the wikis ─────────
  const shelves = new Map(), shelf = w => { const f = path.join(h.dir(w), '.search', NAME + '.bin'); let s = shelves.get(f); if (!s) shelves.set(f, s = new R.Shelf(f, DIM)); return s }
  let busy = false, again = false, soon = null
  const later = () => { if (on()) { clearTimeout(soon); soon = setTimeout(tend, 1500) } }
  async function tend() {
    if (!on()) return
    if (busy) { again = true; return }
    busy = true; again = false
    try {
      const work = h.wikis().map(w => { const rows = R.passages(h.root(), w), keys = new Set(rows.map(r => r.p.key)), s = shelf(w), todo = new Map(); for (const r of rows) if (!s.get(r.p.key)) todo.set(r.p.key, r.p.say); return { w, s, keys, todo: [...todo] } })
      left = work.reduce((m, x) => m + x.todo.length, 0)
      if (left) tell(true)
      for (const { w, s, keys, todo } of work) {
        if (!todo.length && s.map.size === keys.size) continue
        const keep = () => { if (h.there(w)) s.save(keys) }          // a wiki deleted meanwhile does not come back
        for (let i = 0; i < todo.length; i += 3) {
          const part = todo.slice(i, i + 3), vs = await ask(part.map(x => x[1]))
          part.forEach(([k], j) => s.add(k, vs[j])); left -= part.length; tell()
          if (i % 60 === 57) keep()
        }
        keep()
      }
      err = ''
    } catch (e) { if (e.message !== 'closed') err = 'The wikis could not be read for search by meaning: ' + e.message }
    left = 0; busy = false; tell(true)
    if (again) later()
  }
  return { status, on, woken: () => !!child, wake, get, cancel, remove, close, vec, shelf, tend, later, TOTAL }
}
