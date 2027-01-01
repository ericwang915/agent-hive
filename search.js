// Pure logic: finding the passages of a wiki that answer a question, in two ways at once.
//   by words (BM25): exact names, numbers and codes
//   by meaning (vectors, see meaning.js): the same thing said otherwise, also in another language
// The two are added up, not ranked against each other: a weak match by words would otherwise push a good one by meaning down. Without the model for
// meaning it goes by words alone. Nothing here asks a model of a company, and nothing leaves this Mac. No Electron dependency
'use strict'
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const W = require('./wiki')

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u, CJKS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu
const STOP = new Set('the a an of to in on is are was were be been and or for with what which who how does do did our we it its this that these those from by as at about i you can could should would will when where why there their long much many often they them have has had not no my your us so if than then any some into out up just please tell me know see 什么 怎么 我们 哪些 的是 是什 是不 有没 没有 怎样 如何 多少 请问 一下 告诉 可以 这个 那个 吗 呢 的 了 是'.split(' '))
// A word and its forms count as one: refund, refunds; price, prices, pricing. Only for plain words, a code stays as it is
const stem = w => { if (!/^[a-z]{4,}$/.test(w)) return w; const s = w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1'), t = s.replace(/(?<=[a-z]{3})(?:ing|ed)$/, ''); return (t.length > 3 || t === s ? t : s).replace(/(?<=[a-z]{3})e$/, '') }
const STOPS = new Set([...STOP].flatMap(w => [w, stem(w)]))
// Words, codes such as E-4107 whole and in parts, and for Chinese and Japanese every two characters that stand next to each other
function toks(s) {
  const out = [], low = String(s || '').normalize('NFKC').toLowerCase()
  for (const w of low.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+|[\p{L}\p{N}_]+(?:[-.#][\p{L}\p{N}_]+)*/gu) || []) {
    if (/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(w)) { if (w.length < 2) out.push(w); for (let i = 0; i < w.length - 1; i++) out.push(w.slice(i, i + 2)) }
    else if (/[-.#]/.test(w)) out.push(w, ...w.split(/[-.#]/).map(stem)); else if (!/^\p{L}$/u.test(w)) out.push(stem(w))
  }
  return out
}

// ───────── Passages ─────────
// How much room a text takes for the model: a Chinese character counts for about three letters
const SIZE = 900, SIZE_MAX = 1400, PER_SOURCE = 400
const heft = s => s.length + 2.2 * (s.match(CJKS) || []).length
// A piece that is too long on its own is cut at line ends, then at sentence ends, then anywhere
function pieces(s, cuts = [/\n/, /(?<=[.!?。！？；;])\s*/u, null]) {
  if (heft(s) <= SIZE_MAX) return [s]
  const by = cuts[0]
  if (!by) { const out = [], n = CJK.test(s) ? 400 : 1200; for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n)); return out }
  const parts = s.split(by).filter(x => x && x.trim()), sep = by.source === '\\n' ? '\n' : ' ', out = []
  if (parts.length < 2) return pieces(s, cuts.slice(1))
  for (const p of parts.flatMap(x => pieces(x, cuts.slice(1)))) { const last = out[out.length - 1]; if (last !== undefined && heft(last) + heft(p) <= SIZE) out[out.length - 1] = last + sep + p; else out.push(p) }
  return out
}
// Cut where a heading starts, and small neighbours under the same heading kept together. → [{head, text}]
function chunks(body) {
  const out = [], path_ = []
  let code = false, buf = []
  const flush = () => {
    const head = path_.filter(Boolean).join(' › '), paras = buf.join('\n').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean); buf = []
    let first = true
    for (const p of paras.flatMap(x => pieces(x))) { const last = out[out.length - 1]; if (!first && last && heft(last.text) + heft(p) <= SIZE) last.text += '\n\n' + p; else out.push({ head, text: p }); first = false }
  }
  for (const l of String(body || '').split('\n')) {
    if (/^\s*```/.test(l)) code = !code
    const h = !code && /^(#{1,6})\s+(.+?)\s*#*$/.exec(l)
    if (h) { flush(); path_.length = h[1].length - 1; path_[h[1].length - 1] = h[2].replace(/[*_`]/g, '') } else buf.push(l)
  }
  flush()
  return out
}
// One document of a wiki as passages, ready to be scored. What is given to the model for meaning is what is hashed, so a passage that did not change is not read again
function passagesOf(doc) {
  const list = chunks(doc.body).slice(0, doc.kind === 'source' ? PER_SOURCE : 200)
  if (!list.length) list.push({ head: '', text: doc.about || doc.title })
  return list.map((c, i) => {
    const say = [[doc.title, c.head].filter(Boolean).join(' › '), i === 0 && doc.about, c.text].filter(Boolean).join('\n'), tf = new Map()
    let len = 0
    for (const t of toks(say)) { tf.set(t, (tf.get(t) || 0) + 1); len++ }
    return { kind: doc.kind, id: doc.id, title: doc.title, about: doc.about || '', updated: doc.updated || '', rests: doc.rests || [], head: c.head, text: c.text, say, key: crypto.createHash('sha1').update(say).digest('hex').slice(0, 16), tf, len }
  })
}
const kept = new Map()                                    // by file, while it stays as it is
function docs(root, wiki, kind) {
  const folder = path.join(W.dir(root, wiki.id), kind === 'page' ? 'pages' : 'sources'), out = []
  let names = []
  try { names = fs.readdirSync(folder) } catch {}
  const have = new Set(names)
  for (const f of kept.keys()) if (path.dirname(f) === folder && !have.has(path.basename(f))) kept.delete(f)          // deleted since
  for (const n of names) {
    const id = n.slice(0, -3)
    if (!n.endsWith('.md') || !W.ID.test(id)) continue
    const f = path.join(folder, n)
    try {
      const st = fs.statSync(f), stamp = `${st.mtimeMs}:${st.size}`
      let k = kept.get(f)
      if (!k || k.stamp !== stamp) { const d = kind === 'page' ? W.page(root, wiki.id, id) : W.source(root, wiki.id, id); k = { stamp, list: passagesOf({ kind, id, title: d.title, about: d.about, updated: d.updated || (d.added || '').slice(0, 10), rests: d.sources, body: W.bare(d.body) }) }; kept.set(f, k) }
      out.push(...k.list)
    } catch {}
  }
  return out
}
const passages = (root, wiki) => [...docs(root, wiki, 'page'), ...docs(root, wiki, 'source')].map(p => ({ p, wiki }))

// ───────── Scoring ─────────
const K = 1.2, B = .75, WORDS = .2
const PAIR = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
// rows: [{p, wiki}], vec: the question as a vector or null, at(row): the vector of a passage or undefined. → the best documents with the passages that matter:
// [{wiki, wikiName, kind, id, title, about, updated, s, words, parts: [{head, text, key}]}], strongest first
function rank(rows, q, { vec, at, max = 6, parts = 2 } = {}) {
  const ts = [...new Set(toks(q))].filter(t => !STOPS.has(t)).slice(0, 40), N = rows.length
  if (!N || (!ts.length && !vec)) return []
  const avg = rows.reduce((n, r) => n + r.p.len, 0) / N || 1, one = ts.map(t => PAIR.test(t) && [...t].length === 1),
    of = (r, i) => (one[i] ? +r.p.say.includes(ts[i]) : r.p.tf.get(ts[i]) || 0),          // a character on its own is looked for inside the pairs
    // most pairs in a Chinese question are no words at all but the seam between two, and stand nowhere: they must not count as something the wiki does not know
    idf = ts.map((t, i) => { let n = 0; for (const r of rows) if (of(r, i)) n++; return Math.log(1 + (N - n + .5) / (n + .5)) * (!n && PAIR.test(t) ? .1 : 1) }), all = idf.reduce((a, b) => a + b, 0)
  const byDoc = new Map()
  for (const r of rows) {
    // how much of the question stands in it, where a rare word counts for more than a common one
    let got = 0
    ts.forEach((t, i) => { const f = of(r, i); if (f) got += idf[i] * Math.min(1, f * (K + 1) / (f + K * (1 - B + B * r.p.len / avg))) })
    const words = all ? got / all : 0, v = vec && at(r), near = v ? Math.max(0, dot(vec, v)) : vec ? .45 * words : 0
    const s = (vec ? near + WORDS * words : words) * (r.p.kind === 'source' ? .9 : 1)          // a page says it shorter and newer than what it was made of
    if (s <= 0) continue
    const k = `${r.wiki.id}/${r.p.kind}/${r.p.id}`, d = byDoc.get(k) || { wiki: r.wiki.id, wikiName: r.wiki.name, kind: r.p.kind, id: r.p.id, title: r.p.title, about: r.p.about, updated: r.p.updated, rests: r.p.rests || [], s: 0, words: 0, parts: [] }
    d.parts.push({ head: r.p.head, text: r.p.text, key: r.p.key, s }); if (s > d.s) d.s = s; if (words > d.words) d.words = words
    byDoc.set(k, d)
  }
  const list = [...byDoc.values()].sort((a, b) => b.s - a.s), top = list.length ? list[0].s : 0, least = Math.max(vec ? .2 : .1, top * (vec ? .6 : .5))
  const told = (d, i) => d.kind === 'source' && list.slice(0, i).some(x => x.wiki === d.wiki && x.rests.includes(d.id))          // a page that fits better says it already
  return list.filter((d, i) => d.s >= least && !told(d, i)).slice(0, max).map(d => ({ ...d, parts: d.parts.sort((a, b) => b.s - a.s).filter(x => x.s >= Math.max(least, d.s * .75)).slice(0, parts) }))
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s / 127 }          // b is kept in whole numbers from -127 to 127
// Good enough to be put in front of a bee that did not ask for it. Measured on questions with and without an answer in the wiki: what has nothing to do
// with it stays below .41. loose: for a CLI that cannot ask for itself
const strong = (d, vec, loose) => (vec ? d.s >= (loose ? .36 : .42) || (d.words >= .6 && d.s >= .36) : d.words >= .5)

// A place for the vectors: in a hidden folder of the wiki, one file for each model, 16 letters of hash and the numbers
class Shelf {
  constructor(file, dim) { this.file = file; this.dim = dim; this.map = new Map(); try { const b = fs.readFileSync(file), n = 8 + dim; if (b.length % n === 0) for (let i = 0; i < b.length; i += n) this.map.set(b.toString('hex', i, i + 8), new Int8Array(b.buffer, b.byteOffset + i + 8, dim)) } catch {} }
  get(k) { return this.map.get(k) }
  add(k, v) { const x = new Int8Array(this.dim); for (let i = 0; i < this.dim; i++) x[i] = Math.round(Math.max(-1, Math.min(1, v[i])) * 127); this.map.set(k, x) }
  // what is not in the wiki any more goes
  save(keys) { for (const k of this.map.keys()) if (!keys.has(k)) this.map.delete(k); const out = [...this.map].map(([k, v]) => Buffer.concat([Buffer.from(k, 'hex'), Buffer.from(v.buffer, v.byteOffset, v.length)])); fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file + '.tmp', Buffer.concat(out)); fs.renameSync(this.file + '.tmp', this.file) }
}

// ───────── What a bee gets ─────────
const link = d => `[${d.title.replace(/[[\]]/g, '')}](#wiki/${d.wiki}/${d.id})`
const clip = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + ' …' : s)
// what stands in a passage cannot end the block it is handed over in
const shut = s => String(s).replace(/<(?=\/?hive-context)/gi, '&lt;')
const asText = list => shut(list.map(d => `### ${link(d)}\n${d.wikiName}, ${d.kind === 'page' ? 'page' : 'a source as it came in'}${d.updated ? `, ${d.updated}` : ''}\n${d.parts.map(p => `${p.head ? `(${p.head}) ` : ''}${clip(p.text, 1500)}`).join('\n…\n')}`).join('\n\n'))

module.exports = { toks, stem, chunks, passages, rank, strong, Shelf, shut, asText, link, clip }
