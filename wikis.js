// Main window: the Wiki page, the Wiki tab beside a chat, and the Librarian's place in the sidebar. Loaded before app.js, which owns the state
'use strict'

let WK = { wikis: [], now: null, takes: [], sense: {} }          // what keeper.js says there is
const wk = { id: '', page: '', src: '', at: null, edit: null, q: '', found: null, draft: '' }          // what the page shows
const everyBee = () => [...S.agents, ...(S.keeper ? [S.keeper] : [])]
const wikiById = id => WK.wikis.find(w => w.id === id)
const wikiFor = (w, a) => !w.scope || w.scope.bees.includes(a.id) || !!(projOf(a) && w.scope.projects.includes(projOf(a).id))
const wikiBees = w => S.agents.filter(a => wikiFor(w, a))
const PKIND = { overview: ['Overview', 'Overview'], entity: ['Entity', 'Entities'], concept: ['Concept', 'Concepts'], comparison: ['Comparison', 'Comparisons'], summary: ['Summary', 'Summaries'] }          // one, many; in the order they are shown
let wikiAs = 'graph', wikiSrcs = false                    // graph or list; whether the graph shows the sources too
try { wikiAs = localStorage.getItem('wiki-as') === 'list' ? 'list' : 'graph'; wikiSrcs = localStorage.getItem('wiki-srcs') === '1' } catch {}
const jobsOf = w => w.sources.filter(s => w.jobs[s.id])
async function loadWikis() {
  const r = await hive.call('wikis')
  if (!r || r.error) return
  WK = r
  if (wk.id && !wikiById(wk.id)) Object.assign(wk, { id: '', page: '', src: '', at: null, edit: null })
  renderQueen(); renderBee()
  if (view === 'wiki' && wk.page && !wk.edit) await openAt(wk.id, wk.page)          // the page in front may say something else by now
  else renderWiki()
}
async function openWiki(id, p = '', src = '') { Object.assign(wk, { id, page: '', src: '', at: null, edit: null, log: null, asks: false, q: '', found: null }); if (p || src) await openAt(id, p, src); if (view !== 'wiki') show('wiki'); else { if (document.activeElement && document.activeElement.id === 'wk-q') document.activeElement.blur(); renderWiki(); $('#main').scrollTop = 0 } }
async function openAt(id, p, src) {
  const w = wikiById(id), isSrc = src || (w && !w.pages.some(x => x.id === p) && w.sources.some(x => x.id === p) && p)
  const r = await hive.call(isSrc ? 'wikiSource' : 'wikiPage', id, isSrc || p)
  if (!r || r.error) { Object.assign(wk, { page: '', src: '', at: null }); return renderWiki() }
  Object.assign(wk, { id, log: null, page: isSrc ? '' : p, src: isSrc || '', at: r }); renderWiki()
}

// [[page]] and [[source]] become buttons: a page by its title, a source as a small number
function wikiMd(w, body) {
  const nums = [], esc1 = s => s.replace(/([[\]\\*_`<>])/g, '\\$1')
  const md = String(body || '').split(/(```[\s\S]*?```|`[^`\n]*`)/).map((part, i) => (i % 2 ? part : part.replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (m, to, label) => {
    const id = to.trim().replace(/^(?:pages|sources)\//, '').replace(/\.md$/, ''), p = w.pages.find(x => x.id === id), s = !p && w.sources.find(x => x.id === id)
    if (s) { if (!nums.includes(id)) nums.push(id); return `[${nums.indexOf(id) + 1}](#wks:${encodeURIComponent(id)})` }
    return p || w.gaps[id] ? `[${esc1(label || (p ? p.title : id.replace(/-/g, ' ')))}](#wkp:${encodeURIComponent(id)})` : esc1(label || id)
  }))).join('')
  const html = renderMd(md).replace(/<a [^>]*href="#wk([ps]):([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (m, k, id, label) => { id = decodeURIComponent(id); const s = k === 's' && w.sources.find(x => x.id === id); const gap = k === 'p' && !w.pages.some(x => x.id === id); return `<button class="wk-${k}${gap ? ' gap' : ''}" data-act="${gap ? 'wk-gap' : 'wk-go'}" data-p="${esc(id)}"${s ? ` title="${esc(s.title)}"` : gap ? ' title="No page yet. Click to write it"' : ''}>${label}</button>` })
  return { html, nums }
}

// Search by meaning: one line that offers it, shows the download, and is gone once it is on
const SENSE = 'Finds what means the same, also when it is said in other words or in another language.'
function senseHtml() {
  const s = WK.sense || {}, mb = n => Math.round(n / 1e6)
  if (s.getting) return `<div class="wk-sense"><div class="grow"><b>Getting search by meaning</b><span>${mb(s.got)} of ${mb(s.total)} MB</span><div class="wk-bar"><i style="width:${(s.got / s.total * 100).toFixed(1)}%"></i></div></div><button class="btn" data-act="wk-sense" data-k="stop">Stop</button></div>`
  if (s.wanted && s.err) return `<div class="wk-sense"><div class="grow"><b>Search by meaning</b><span class="bad">${esc(s.err)}. Until then the wikis are searched by words.</span></div><button class="btn" data-act="wk-sense" data-k="off">Turn off</button><button class="btn primary" data-act="wk-sense" data-k="on">Try again</button></div>`
  if (s.on) return s.left > 3 ? `<div class="wk-sense slim"><span class="spin"></span><span>Preparing search by meaning, ${plural(s.left, 'passage')} to go</span></div>` : ''
  return s.asked || !s.total ? '' : `<div class="wk-sense"><div class="grow"><b>Search by meaning too</b><span class="last" data-act="strip-more">One ${mb(s.total)} MB download from Hugging Face. Then it finds other words and languages too, all on this Mac</span></div><button class="btn ghost" data-act="wk-sense" data-k="later">Not now</button><button class="btn primary" data-act="wk-sense" data-k="on">Turn on</button></div>`
}
// The same in Settings
const senseRow = () => { const s = WK.sense || {}; return [`${SENSE} ${s.on ? 'On. It runs on this Mac and takes about 1 GB of memory while it is in use' : s.getting ? 'The model is on its way' : `Needs one download of ${Math.round((s.total || 0) / 1e6)} MB and then runs on this Mac. Without it the wikis are searched by words`}.`, `<button class="btn" data-act="wk-sense" data-k="${s.on || s.getting || s.wanted ? 'off' : 'on'}">${s.on || s.getting || s.wanted ? 'Turn off and delete it' : 'Turn on'}</button>`] }

// ───────── The page ─────────
const keeperLine = () => {
  const k = S.keeper
  if (WK.now && WK.now.check) return `Checking ${WK.now.title}`
  const n = WK.wikis.reduce((s, w) => s + jobsOf(w).filter(x => !w.jobs[x.id].err).length, 0)
  return WK.now ? `Reading “${WK.now.title}”${n > 1 ? `, ${n - 1} more waiting` : ''}` : k && statusOf(k) === 'running' ? 'Talking to you' : n ? `${plural(n, 'source')} waiting` : ''
}
const keeperHtml = () => (S.keeper ? strip(beeSvg(S.keeper, 'happy', 42, false, WK.now || statusOf(S.keeper) === 'running' ? 'running' : 'idle', '', 0), S.keeper.name,
  esc(keeperLine()) || 'Sorts what you add into pages, notes where it is from, and answers what you ask', `<button class="btn" data-act="wk-chat">${ICON.chat}Chat</button>`) : '')
const whoReads = w => { const b = wikiBees(w); return !w.scope ? `<span class="wk-who">${ICON.hive}Every bee</span>` : `<span class="wk-who" title="${esc(b.map(a => a.name).join(', ')) || 'Nobody'}">${b.slice(0, 5).map(a => beeFace(a, 18)).join('')}${b.length ? (b.length > 5 ? `+${b.length - 5}` : b.length === 1 ? esc(b[0].name) : '') : 'Nobody'}</span>` }
const from1 = s => { try { return /^https?:/.test(s.from) ? new URL(s.from).hostname.replace(/^www\./, '') : s.from } catch { return s.from } }
function wikiList() {
  return WK.wikis.map(w => {
    const on = wk.id === w.id && !wk.found, busy = WK.now && WK.now.wiki === w.id
    return `<button class="wk-w${on && !wk.page && !wk.src ? ' on' : ''}" data-act="wk-open" data-id="${esc(w.id)}">${busy ? '<span class="spin"></span>' : ICON.book}<span class="grow ell">${esc(w.name)}</span>${w.open.length ? `<span class="need-n" title="For you to decide">${w.open.length}</span>` : ''}<span class="cnt">${w.pages.length || ''}</span></button>`
      + (on ? `<div class="wk-kids">${w.pages.map(p => `<button class="wk-k${wk.page === p.id ? ' on' : ''}" data-act="wk-go" data-p="${esc(p.id)}" title="${esc(p.about || p.title)}"><span class="ell">${esc(p.title)}</span></button>`).join('')}</div>` : '')
  }).join('') + `<button class="side-new" data-act="wk-new">New wiki…</button>`
}
function jobRow(w, s) {
  const j = w.jobs[s.id], at = WK.now && WK.now.wiki === w.id && WK.now.source === s.id
  const say = at ? 'Reading it now' : j.err ? esc(j.err) : j.why ? `${esc(j.why)}. Tries again ${esc(midText(new Date(j.next)))}` : 'Waiting'
  return `<div class="wk-job${j.err ? ' bad' : ''}">${at ? '<span class="spin"></span>' : j.err ? ICON.x : ICON.clock}<button class="t ell" data-act="wk-go" data-p="${esc(s.id)}">${esc(s.title)}</button><span class="v">${say}</span>${!at && (j.err || j.why) ? `<button class="btn sm" data-act="wk-retry" data-p="${esc(s.id)}">Try again</button>` : ''}</div>`
}
// ───────── The pages as a picture ─────────
const kindMark = k => `<i class="wk-m ${k}"></i>`
const gapTitle = id => { const t = id.replace(/-/g, ' '); return t[0].toUpperCase() + t.slice(1) }
function graphOf(w) {
  const nodes = w.pages.map(p => ({ id: p.id, kind: p.kind, title: p.title, about: p.about })), have = new Set(nodes.map(n => n.id)), seen = new Set(), edges = []
  for (const g of Object.keys(w.gaps)) { nodes.push({ id: g, kind: 'gap', title: gapTitle(g), about: 'Linked, but there is no page yet' }); have.add(g) }
  if (wikiSrcs) for (const s of w.sources) { nodes.push({ id: s.id, kind: 'source', title: s.title, about: from1(s) }); have.add(s.id) }
  const tie = (a, b) => { const k = a < b ? a + ' ' + b : b + ' ' + a; if (a !== b && have.has(a) && have.has(b) && !seen.has(k)) { seen.add(k); edges.push([a, b]) } }
  for (const p of w.pages) { for (const l of p.links) tie(p.id, l); if (wikiSrcs) for (const s of p.sources) tie(p.id, s) }
  const n = {}
  for (const [a, b] of edges) { n[a] = (n[a] || 0) + 1; n[b] = (n[b] || 0) + 1 }
  const p = id => w.pages.find(x => x.id === id)
  for (const x of nodes) x.more = x.kind === 'gap' ? 'Click to write it' : x.kind === 'source' ? 'Source' : [PKIND[x.kind][0], n[x.id] ? plural(n[x.id], 'link') : 'no links', plural(p(x.id).sources.length, 'source')].join(' · ')
  return { nodes, edges }
}
const markBtn = (k, n, what, tip) => (n ? ` · <button class="lnk" data-act="wk-mark" data-k="${k}" title="${tip}">${n} ${what}</button>` : '')
const graphHtml = w => {
  const kinds = Object.keys(PKIND).filter(k => w.pages.some(p => p.kind === k)), gaps = Object.keys(w.gaps).length
  return `<div class="wk-graph"><canvas id="wk-canvas" role="img" aria-label="${esc(w.name)}: how its ${plural(w.pages.length, 'page')} are linked. The list shows the same pages"></canvas><div class="wk-tip" id="wk-tip" hidden></div>
    <div class="wk-zoom"><button class="btn sm icon" data-act="wk-zoom" data-k="1.35" title="Closer">${ICON.plus}</button><button class="btn sm icon" data-act="wk-zoom" data-k=".74" title="Further away"><b>–</b></button><button class="btn sm" data-act="wk-zoom" data-k="0" title="Show all of it">Fit</button></div></div>
    <div class="wk-leg">${kinds.map(k => `<span>${kindMark(k)}${PKIND[k][0]}</span>`).join('')}${gaps ? `<span>${kindMark('gap')}No page yet</span>` : ''}${w.sources.length ? `<label><input type="checkbox" id="wk-srcs" ${wikiSrcs ? 'checked' : ''}>Sources${wikiSrcs ? kindMark('source') : ''}</label>` : ''}<span class="grow"></span><span class="n">${plural(w.pages.length, 'page')}${markBtn('alone', w.alone.length, 'without links', 'Show which')}${markBtn('gap', gaps, 'missing', 'Named on a page, but without one of their own')}</span></div>`
}
function graphShow() {
  const el = $('#wk-canvas'), w = wikiById(wk.id)
  if (!el || !w) return GRAPH.off()
  const g = graphOf(w)
  GRAPH.show(el, $('#wk-tip'), { ...g, key: w.id, sig: JSON.stringify([w.id, g]), open: n => {
    if (n.kind === 'gap') writeGap(n.id); else openAt(w.id, n.id).then(() => { $('#main').scrollTop = 0 })
  } })
}
const writeGap = id => { wk.edit = { title: gapTitle(id), about: '', kind: 'concept', body: '', isNew: true, id }; wk.page = ''; renderWiki(); $('#wk-body').focus() }
const pageRows = list => `<div class="wk-rows">${list.map(p => `<button class="wk-r" data-act="wk-go" data-p="${esc(p.id)}">${kindMark(p.kind)}<b class="ell">${esc(p.title)}</b><span class="ell grow">${esc(p.about)}</span><span class="d">${esc(p.updated.slice(5))}</span></button>`).join('')}</div>`
function pageList(w) {
  const parts = Object.keys(PKIND).map(k => [k, w.pages.filter(p => p.kind === k)]).filter(x => x[1].length)
  return parts.length < 2 ? pageRows(w.pages) : parts.map(([k, l]) => `<h4>${PKIND[k][l.length > 1 ? 1 : 0]}</h4>${pageRows(l)}`).join('')
}
const askHtml = (w, q) => `<div class="ask-card"><div class="q">${esc(q.text)}</div><div class="acts"><button class="btn sm primary" data-act="wk-tell" data-q="${q.id}">Tell ${esc((S.keeper || {}).name || 'the Librarian')}</button>${w.pages.some(p => p.id === q.page) ? `<button class="btn sm" data-act="wk-go" data-p="${esc(q.page)}">Open the page</button>` : ''}<button class="btn sm ghost" data-act="wk-settle" data-q="${q.id}">Dismiss</button></div></div>`
function checkRow(w) {
  const c = w.check, at = WK.now && WK.now.wiki === w.id && WK.now.check
  if (!c) return ''
  return `<div class="wk-job${c.err ? ' bad' : ''}">${at ? '<span class="spin"></span>' : c.err ? ICON.x : ICON.clock}<span class="t">Check of the whole wiki</span><span class="v">${at ? 'Looking for contradictions, old statements and missing links' : c.err ? esc(c.err) : c.why ? `${esc(c.why)}. Tries again ${esc(midText(new Date(c.next)))}` : 'Waiting'}</span>${!at && (c.err || c.why) ? '<button class="btn sm" data-act="wk-check">Try again</button>' : ''}</div>`
}
function wikiFront(w) {
  const jobs = jobsOf(w), rest = w.sources.filter(s => !w.jobs[s.id]), both = w.pages.length > 1, as = both ? wikiAs : 'list'
  return `<div class="wk-h"><div class="grow"><h2 class="round">${esc(w.name)}</h2>${w.about ? `<p>${esc(w.about)}</p>` : ''}</div><button class="wk-whob" data-act="wk-edit" title="Who can use it">${whoReads(w)}</button><button class="btn sm icon ghost" data-act="wk-more" title="More">${ICON.more}</button></div>
    <div class="wk-add" id="wk-add"><textarea id="wk-text" rows="1" spellcheck="false" placeholder="Paste a link or some text, or drop files here">${esc(wk.draft)}</textarea><div class="row"><button class="btn sm ghost" data-act="wk-pick" title="${esc(WK.takes.join(', '))}">${ICON.plus}Files</button><button class="btn sm primary" data-act="wk-add" ${wk.draft.trim() ? '' : 'disabled'}>Add</button></div></div>
    ${jobs.length || w.check ? `<div class="wk-jobs">${jobs.map(s => jobRow(w, s)).join('')}${checkRow(w)}</div>` : ''}
    ${w.open.length ? `<button class="wk-askl" data-act="wk-asks" aria-expanded="${wk.asks}"><span class="need-n">${w.open.length}</span><b>For you to decide</b><span class="ell grow">${wk.asks ? '' : esc(w.open[0].text)}</span><span class="v">${wk.asks ? 'Hide' : 'Show'}</span></button>${wk.asks ? w.open.map(q => askHtml(w, q)).join('') : ''}` : ''}
    <h3>Pages${w.pages.length && as === 'list' ? ` <span>${w.pages.length}</span>` : ''}<span class="grow"></span><button class="btn sm ghost" data-act="wk-write">${ICON.plus}Write one</button>${both ? `<span class="seg sm">${[['graph', 'Graph'], ['list', 'List']].map(([k, l]) => `<button type="button" class="${as === k ? 'on' : ''}" data-act="wk-as" data-k="${k}">${l}</button>`).join('')}</span>` : ''}</h3>
    ${w.pages.length ? (as === 'graph' ? graphHtml(w) : pageList(w)) : `<div class="wk-none">${jobs.length ? 'The first pages are on their way' : 'Add a source, and its pages appear here'}</div>`}
    ${rest.length ? `<h3>Sources <span>${rest.length}</span></h3><div class="wk-rows">${rest.map(s => `<button class="wk-r" data-act="wk-go" data-p="${esc(s.id)}">${/^https?:/.test(s.from) ? ICON.link : ICON.files}<b class="ell">${esc(s.title)}</b><span class="ell grow">${esc(from1(s))}${s.by && s.by !== 'you' ? `${s.from ? ' · ' : ''}saved by ${esc(s.by)}` : ''}</span><span class="d">${esc(s.added.slice(5, 10))}</span></button>`).join('')}</div>` : ''}`
}
const crumb = (w, more) => `<div class="wk-c"><button class="lnk" data-act="wk-open" data-id="${esc(w.id)}">${ICON.left}${esc(w.name)}</button><span class="grow"></span>${more}</div>`
function wikiPage(w) {
  const p = wk.at
  if (wk.edit) return `${crumb(w, '')}<div class="wk-e"><input type="text" id="wk-title" maxlength="120" placeholder="Title" spellcheck="false" value="${esc(wk.edit.title)}"><input type="text" id="wk-about" maxlength="200" placeholder="One line: what this page answers" spellcheck="false" value="${esc(wk.edit.about)}"><div class="row">${Object.keys(PKIND).map(k => `<button type="button" class="wk-kind${wk.edit.kind === k ? ' on' : ''}" data-act="wk-kind" data-k="${k}">${kindMark(k)}${PKIND[k][0]}</button>`).join('')}</div><textarea id="wk-body" spellcheck="false" placeholder="Write in Markdown. [[page]] links to another page">${esc(wk.edit.body)}</textarea><div class="row"><span class="faint grow">What you write stays when the Librarian works on this page</span><button class="btn" data-act="wk-cancel">Cancel</button><button class="btn primary" data-act="wk-save">Save</button></div></div>`
  const { html, nums } = wikiMd(w, p.body), srcs = [...nums, ...p.sources.filter(s => !nums.includes(s))].map(id => w.sources.find(s => s.id === id)).filter(Boolean)
  return `${crumb(w, `<button class="btn sm ghost" data-act="wk-change">${ICON.edit}Edit</button><button class="btn sm icon ghost danger" data-act="wk-drop" title="Delete this page">${ICON.trash}</button>`)}
    <article class="wk-art"><h2 class="round">${esc(p.title)}</h2>${p.about ? `<p class="ab">${esc(p.about)}</p>` : ''}<div class="md">${html}</div>
    ${srcs.length ? `<h3>Rests on</h3><ol class="wk-s">${srcs.map(s => `<li><button class="lnk" data-act="wk-go" data-p="${esc(s.id)}">${esc(s.title)}</button> <span>${esc([from1(s), s.added.slice(0, 10)].filter(Boolean).join(' · '))}</span></li>`).join('')}</ol>` : ''}
    ${p.links.length ? `<h3>Linked from</h3><div class="wk-l">${p.links.map(x => `<button class="chip" data-act="wk-go" data-p="${esc(x.id)}">${esc(x.title)}</button>`).join('')}</div>` : ''}</article>`
}
function wikiSource(w) {
  const s = wk.at, used = w.pages.filter(p => p.sources.includes(s.id))
  return `${crumb(w, `${s.file || /^https?:/.test(s.from) ? `<button class="btn sm ghost" data-act="wk-orig">${ICON.window}Open the original</button>` : ''}${w.jobs[s.id] ? '' : '<button class="btn sm ghost" data-act="wk-again" title="Work it into the pages once more">Read it again</button>'}<button class="btn sm icon ghost danger" data-act="wk-drops" title="Delete this source">${ICON.trash}</button>`)}
    <article class="wk-art"><h2 class="round">${esc(s.title)}</h2><p class="ab">${esc([s.from, `added ${s.added.slice(0, 10)}`, s.by && s.by !== 'you' && 'by ' + s.by].filter(Boolean).join(' · '))}</p>
    ${used.length ? `<div class="wk-l"><span class="faint">Used in</span>${used.map(x => `<button class="chip" data-act="wk-go" data-p="${esc(x.id)}">${esc(x.title)}</button>`).join('')}</div>` : ''}<div class="wk-raw">${esc(s.body.slice(0, 200000))}</div></article>`
}
const LOGGED = { ingest: 'Taken in', query: 'Looked up', lint: 'Checked', made: 'Made', changed: 'Changed', 'changed by you': 'Changed by you', removed: 'Removed', rules: 'Rules' }
const wikiLog = w => `${crumb(w, '')}<h3>History</h3>${wk.log.length ? `<div class="wk-log">${wk.log.map(l => `<div><span class="d">${esc(l.at)}</span><b>${esc(LOGGED[l.what] || l.what)}</b><span>${esc(l.text)}</span></div>`).join('')}</div>` : '<div class="wk-none">Nothing has happened here yet</div>'}`
const pageKind = x => { const w = wikiById(x.wiki), p = w && w.pages.find(p => p.id === x.id); return p ? kindMark(p.kind) : ICON.files }
const wikiFound = () => `<h3>Found <span>${wk.found.length}</span>${wk.deep ? '<span class="spin"></span>' : ''}<span class="grow"></span>${S.keeper ? `<button class="btn sm" data-act="wk-ask">${ICON.chat}Ask ${esc(S.keeper.name)}</button>` : ''}</h3>${wk.found.length ? `<div class="wk-rows">${wk.found.map(x => `<button class="wk-r two" data-act="wk-hit" data-id="${esc(x.wiki)}" data-p="${esc(x.id)}">${pageKind(x)}<span class="grow"><b class="ell">${esc(x.title)}${x.head ? ` <i>${esc(x.head)}</i>` : ''}</b><span class="two">${esc(x.snip)}</span></span><span class="d">${esc(x.wikiName)}</span></button>`).join('')}</div>` : `<div class="wk-none">${wk.deep ? 'Looking…' : 'Nothing about that in any wiki'}</div>`}`
function renderWiki() {
  if (view !== 'wiki') return
  const el = $('#v-wiki')
  if (!wk.id || !wikiById(wk.id)) { wk.id = (WK.wikis[0] || {}).id || ''; wk.page = wk.src = ''; wk.at = null }
  const w = wikiById(wk.id)
  if (!$('#wk-main')) el.innerHTML = `<div class="page-head"><div class="grow"><h1 class="round">Wiki</h1></div><div class="search">${ICON.search}<input type="search" id="wk-q" placeholder="Search the wikis" spellcheck="false"></div><button class="btn primary" data-act="wk-new">${ICON.plus}New wiki</button></div><div id="wk-keeper"></div><div id="wk-sense"></div><div class="wk"><div id="wk-list"></div><div id="wk-main"></div></div>`
  if (!wk.q && document.activeElement !== $('#wk-q')) $('#wk-q').value = ''
  setHtml($('#wk-keeper'), keeperHtml()); setHtml($('#wk-sense'), senseHtml()); setHtml($('#wk-list'), wikiList())
  const main = $('#wk-main'), typing = document.activeElement && ['wk-text', 'wk-body', 'wk-title', 'wk-about'].includes(document.activeElement.id) ? document.activeElement : null
  if (typing && wk.edit) return                          // text being written is left alone
  const pos = typing && [typing.selectionStart, typing.selectionEnd]
  setHtml(main, wk.found ? wikiFound() : !w ? '<div class="wk-none">No wiki yet. Make one, and choose which bees can use it.</div>' : wk.edit || (wk.page && wk.at) ? wikiPage(w) : wk.src && wk.at ? wikiSource(w) : wk.log ? wikiLog(w) : wikiFront(w))
  main.classList.toggle('wide', !!$('#wk-canvas')); graphShow()
  if (pos && $('#wk-text') && document.activeElement !== $('#wk-text')) { $('#wk-text').focus(); $('#wk-text').setSelectionRange(...pos) }
}

// ───────── Name, subject, and who can use it ─────────
async function wikiDialog(w, forBee) {
  const d = $('#editor')
  d.innerHTML = `<div class="dlg-head"><span class="ed-ic">${ICON.book}</span><div class="grow"><h2 class="round">${w ? 'Edit wiki' : 'New wiki'}</h2></div><button type="button" class="btn icon ghost" data-act="wk-shut">${ICON.x}</button></div>
  <div class="dlg-body"><div class="field"><div class="lab">Name</div><input type="text" id="wk-name" maxlength="40" spellcheck="false" style="width:100%" placeholder="Product" value="${esc(w ? w.name : '')}"></div>
    <div class="field"><div class="lab">What it is about <span class="opt">bees read this to know when to look here</span></div><input type="text" id="wk-what" maxlength="300" spellcheck="false" style="width:100%" placeholder="What we sell, what it costs, what users say" value="${esc(w ? w.about : '')}"></div>
    ${scopeForm(w ? w.scope : forBee ? { bees: [forBee], projects: [] } : null)}<div class="wk-hint">A bee that is not ticked is not told about this wiki and cannot search it. The files are on your disk all the same, so do not keep passwords in it.</div></div>
  <div class="dlg-foot"><span class="grow"></span><button type="button" class="btn" data-act="wk-shut">Cancel</button><button type="button" class="btn primary" data-act="wk-keep" data-id="${esc(w ? w.id : '')}">${w ? 'Save' : 'Create'}</button></div>`
  d.showModal(); $('#wk-name').focus()
}

// ───────── The tab beside a chat ─────────
function beeWiki(a) {
  const has = WK.wikis.filter(w => a.keeper || wikiFor(w, a)), not = a.keeper ? [] : WK.wikis.filter(w => !has.includes(w))
  const row = w => {
    const mine = w.scope && w.scope.bees.includes(a.id), sw = !a.keeper && w.scope && (mine || !has.includes(w))
    return `<div class="sk${has.includes(w) ? '' : ' off'}"><button class="main" data-act="wk-see" data-id="${esc(w.id)}" title="Open ${esc(w.name)}"><span class="nm ell wk-n">${esc(w.name)}</span><span class="ds">${esc([w.about, w.pages.length ? plural(w.pages.length, 'page') : 'empty'].filter(Boolean).join(' · '))}</span></button>${sw ? `<label class="sw" title="${mine ? 'Used by' : 'Not given to'} ${esc(a.name)}"><input type="checkbox" data-wiki-on="${esc(w.id)}" data-bee-id="${a.id}" ${mine ? 'checked' : ''}><i></i></label>` : `<span class="faint wk-t">${a.keeper ? '' : w.scope ? 'Its project' : 'Every bee'}</span>`}</div>`
  }
  return sec(a.keeper ? 'The wikis' : 'It can use', has.map(row).join('') || '<div class="mute pad">None yet</div>', `<button class="lnk" data-act="view" data-view="wiki">All wikis</button>`)
    + (not.length ? sec('Not given to it', not.map(row).join('')) : '')
    + `<div class="ps"><button class="side-new" data-act="wk-new"${a.keeper ? '' : ` data-bee-for="${a.id}"`}>${a.keeper ? 'New wiki…' : `New wiki only ${esc(a.name)} can use…`}</button></div>`
    + (a.keeper ? '' : `<div class="mute pad">What you ask is looked up here first, and its answer links the pages it used. Ask it to keep something, and ${esc((S.keeper || {}).name || 'the Librarian')} works it into the pages.</div>`)
}
async function wikiRules(w) {
  const text = await hive.call('wikiRules', w.id), d = $('#editor')
  if (text && text.error) return
  d.innerHTML = `<div class="dlg-head"><span class="ed-ic">${ICON.book}</span><div class="grow"><h2 class="round">Rules for ${esc(w.name)}</h2></div><button type="button" class="btn icon ghost" data-act="wk-shut">${ICON.x}</button></div>
  <div class="dlg-body"><div class="field"><div class="lab">How this wiki is kept <span class="opt">the Librarian reads this before every source</span></div><textarea id="wk-rules" rows="9" maxlength="6000" spellcheck="false" style="width:100%" placeholder="Write everything in Chinese&#10;One page for each customer, with the contact and the last talk&#10;Prices always with the date they are from">${esc(text || '')}</textarea></div><div class="wk-hint">It is the file schema.md in the wiki's folder. Without rules of your own the Librarian keeps to the usual ones: short pages, a source for every statement, and a question to you when two sources disagree.</div></div>
  <div class="dlg-foot"><span class="grow"></span><button type="button" class="btn" data-act="wk-shut">Cancel</button><button type="button" class="btn primary" data-act="wk-rules-save" data-id="${esc(w.id)}">Save</button></div>`
  d.showModal(); $('#wk-rules').focus()
}
// The Librarian's own page says what it is for, without what only a bee of the user's has
const keeperHome = a => {
  const waits = waitsOf(a).filter(c => c.id !== chatId && c.id !== splitId), line = keeperLine()
  return (waits.length ? sec('Needs you', waits.map(askCard).join('')) : '') + soulHtml(a) + (line ? sec('In progress', prow(WK.now ? '<span class="spin"></span>' : ICON.clock, esc(line), '', 'data-act="view" data-view="wiki"')) : '') + beeWiki(a)
}
const keeperMenu = (e, a) => showCtx(e, [
  { label: 'New chat', icon: ICON.plus, run: () => newChat(a.id) }, { label: 'Open the wikis', icon: ICON.book, run: () => show('wiki') }, { label: 'Open in its own window', icon: ICON.window, run: () => call('openWindow', a.id) }, '-',
  { label: 'Rename…', icon: ICON.edit, run: async () => { const n = await askText('Rename the Librarian', a.name, 24); if (n && n !== a.name) call('beeRename', a.id, n) } }, { label: 'Change look…', icon: ICON.smile, run: () => changeLook(a.id) },
  { label: a.mute ? 'Unmute notifications' : 'Mute notifications', icon: a.mute ? ICON.bell : ICON.mute, run: () => call('mute', a.id, !a.mute) },
])

// ───────── What the buttons do ─────────
async function wikiFiles(list) {
  const id = wk.id, bad = []
  let n = 0
  for (const f of list) {
    if (f.size > 30e6) { bad.push(`${f.name}: files up to 30 MB can be added`); continue }
    const r = await hive.call('wikiFile', id, f.name, b64(await f.arrayBuffer()))
    if (r && r.error) bad.push(`${f.name}: ${r.error}`); else n++
  }
  wikiSaid(n, bad)
}
const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }
const wikiSaid = (n, bad) => (bad.length ? toast(bad.join('\n'), 'err') : n ? toast(n === 1 ? 'Added. The Librarian works it in' : `Added ${n} files. The Librarian works them in`) : 0)
const WIKI_ACT = {
  'wk-open': el => openWiki(el.dataset.id), 'wk-see': el => openWiki(el.dataset.id),
  'wk-go': el => { wk.edit = null; wk.found = null; openAt(wk.id, el.dataset.p).then(() => { $('#main').scrollTop = 0 }) },
  'wk-hit': el => openWiki(el.dataset.id, el.dataset.p),
  'wk-as': el => { wikiAs = el.dataset.k; try { localStorage.setItem('wiki-as', wikiAs) } catch {} renderWiki() },
  'wk-zoom': el => (+el.dataset.k ? GRAPH.zoom(+el.dataset.k) : GRAPH.fit()),
  'wk-mark': el => { const w = wikiById(wk.id), on = el.classList.toggle('on'); for (const b of document.querySelectorAll('[data-act="wk-mark"]')) if (b !== el) b.classList.remove('on'); GRAPH.mark(!on ? null : el.dataset.k === 'gap' ? Object.entries(w.gaps).flat(2) : w.alone) },
  'wk-gap': el => writeGap(el.dataset.p),
  'wk-sense': async el => { if (el.dataset.k === 'off' && WK.sense.on && !confirm('Turn off search by meaning?\n\nThe model is deleted. The wikis are searched by words.')) return; await call('wikiSense', el.dataset.k); loadWikis() },
  'wk-ask': () => { const q = wk.q.trim(); if (q) openLast1(S.keeper.id, q) },
  'wk-asks': () => { wk.asks = !wk.asks; renderWiki() }, 'wk-check': () => call('wikiCheck', wk.id),
  'wk-kind': el => { wk.edit.kind = el.dataset.k; for (const b of document.querySelectorAll('.wk-kind')) b.classList.toggle('on', b === el) },
  'wk-rules-save': async el => { if (!await call('wikiRulesSave', el.dataset.id, $('#wk-rules').value)) return; $('#editor').close(); loadWikis() },
  'wk-chat': () => openLast(S.keeper.id),
  'wk-new': el => wikiDialog(null, el.dataset.beeFor), 'wk-edit': () => wikiDialog(wikiById(wk.id)),
  'wk-shut': () => $('#editor').close(),
  'wk-keep': async el => {
    const name = $('#wk-name').value.trim()
    if (!name) return $('#wk-name').focus()
    const r = await call('wikiSave', el.dataset.id, { name, about: $('#wk-what').value, scope: readScope() })
    if (!r) return
    $('#editor').close(); await loadWikis()
    if (!el.dataset.id && view === 'wiki') openWiki(r.id); else if (!el.dataset.id) toast(`${name} is there`)
  },
  'wk-more': el => { const w = wikiById(wk.id); showCtx(under(el), [
    { label: 'Edit…', icon: ICON.edit, run: () => wikiDialog(w) }, { label: w.rules ? 'Rules…' : 'Set rules…', icon: ICON.list, run: () => wikiRules(w) }, { label: 'Check this wiki', icon: ICON.search, run: () => call('wikiCheck', w.id) }, { label: 'History', icon: ICON.clock, run: async () => { const r = await call('wikiLog', w.id); if (r) { Object.assign(wk, { page: '', src: '', at: null, edit: null, found: null, log: r }); renderWiki(); $('#main').scrollTop = 0 } } }, '-', { label: 'Show in Finder', icon: ICON.finder, run: () => call('wikiFolder', w.id) }, '-',
    { label: 'Delete wiki', icon: ICON.trash, danger: true, run: async () => { if (confirm(`Delete the wiki ${w.name}?\n\n${plural(w.pages.length, 'page')} and ${plural(w.sources.length, 'source')} go to the Trash.`) && await call('wikiDelete', w.id)) loadWikis() } }]) },
  'wk-add': async el => {
    const t = wk.draft.trim(), id = wk.id
    if (!t) return
    el.disabled = true; el.textContent = 'Adding…'
    const r = await call('wikiAdd', id, /^https?:\/\/\S+$/i.test(t) ? { url: t } : { text: t })
    if (r) { wk.draft = ''; toast(r.had ? 'It is in this wiki already' : 'Added. The Librarian works it in') }
    $('#wk-main')._h = ''; await loadWikis()
  },
  'wk-pick': async () => { const r = await call('wikiPick', wk.id); if (r) { wikiSaid(r.added.length, r.bad); loadWikis() } },
  'wk-retry': el => call('wikiRetry', wk.id, el.dataset.p), 'wk-again': () => { call('wikiRetry', wk.id, wk.src); openWiki(wk.id) },
  'wk-settle': el => call('wikiSettle', wk.id, el.dataset.q),
  'wk-tell': el => { const w = wikiById(wk.id), q = w.open.find(x => x.id === el.dataset.q); if (q && S.keeper) openLast1(S.keeper.id, `In the wiki ${w.name}${q.page ? `, page ${q.page}` : ''}: ${q.text}\n\nMy answer: `) },
  'wk-orig': () => call('wikiSourceOpen', wk.id, wk.src),
  'wk-change': () => { wk.edit = { title: wk.at.title, about: wk.at.about, kind: wk.at.kind, body: wk.at.body, was: wk.at.body }; renderWiki(); $('#wk-body').focus() },
  'wk-write': () => { wk.edit = { title: '', about: '', kind: 'concept', body: '', isNew: true }; wk.page = ''; renderWiki(); $('#wk-title').focus() },
  'wk-cancel': () => { wk.edit = null; document.activeElement.blur(); renderWiki() },
  'wk-save': async () => {
    const e = wk.edit, r = await call('wikiPageSave', wk.id, wk.page || e.id || '', { title: $('#wk-title').value, about: $('#wk-about').value, kind: e.kind, body: $('#wk-body').value, isNew: !!e.isNew, was: e.was })          // was: the Librarian may have changed the page meanwhile
    if (!r) return
    wk.edit = null; document.activeElement.blur(); await loadWikis(); openAt(wk.id, r.id)
  },
  'wk-drop': async () => { if (!confirm(`Delete the page "${wk.at.title}"?`)) return; if (await call('wikiPageDelete', wk.id, wk.page)) openWiki(wk.id) },
  'wk-drops': async () => {
    const w = wikiById(wk.id), only = w.pages.filter(p => p.sources.length === 1 && p.sources[0] === wk.src && !p.yours)
    if (!confirm(`Delete the source "${wk.at.title}"?${only.length ? `\n\nThese pages rest on nothing else and go too: ${only.map(p => p.title).join(', ')}.` : ''}${w.pages.some(p => p.sources.includes(wk.src) && !only.includes(p)) ? '\n\nOther pages that used it keep their text.' : ''}`)) return
    if (await call('wikiSourceDelete', wk.id, wk.src)) openWiki(wk.id)
  },
}
// its chat, with text waiting in the message box
const openLast1 = (id, text) => openBee(beeLast[id] && chatById(beeLast[id]) ? beeLast[id] : id, { text })
// By words at once, and by meaning as soon as that is there
const wikiFind = debounce(async () => {
  const q = wk.q.trim(), deep = !!q && !!WK.sense.on, same = () => q === wk.q.trim()
  let r = q ? await hive.call('wikiFind', q) : null
  if (!same()) return
  wk.deep = deep; wk.found = r && r.hits ? r.hits : null; renderWiki()
  if (!deep) return
  r = await hive.call('wikiFind', q, true)
  if (!same()) return
  wk.deep = false; if (r && r.hits) wk.found = r.hits; renderWiki()
}, 180)
// A page named in an answer: [Pricing](#wiki/product/pricing)
const goWiki = href => { const m = /^#wiki\/([^/]+)\/(.+)$/.exec(href || ''); if (!m) return false; const [id, p] = [m[1], m[2]].map(decodeURIComponent); if (!wikiById(id)) toast('That wiki is not there any more', 'err'); else openWiki(id, p); return true }
document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="#wiki/"]'); if (a) { e.preventDefault(); goWiki(a.getAttribute('href')) } })
document.addEventListener('input', e => {
  if (e.target.id === 'wk-text') { wk.draft = e.target.value; const b = $('#wk-main [data-act="wk-add"]'); if (b) b.disabled = !wk.draft.trim(); $('#wk-main')._h = '' }
  const part = wk.edit && { 'wk-title': 'title', 'wk-about': 'about', 'wk-body': 'body' }[e.target.id]
  if (part) wk.edit[part] = e.target.value                // kept here too: the page may be drawn again while the pointer is somewhere else
  if (e.target.id === 'wk-q') { wk.q = e.target.value; wikiFind() }
})
document.addEventListener('change', e => { if (e.target.id === 'wk-srcs') { wikiSrcs = e.target.checked; try { localStorage.setItem('wiki-srcs', wikiSrcs ? '1' : '0') } catch {} renderWiki() } })
document.addEventListener('change', async e => { const id = e.target.dataset && e.target.dataset.wikiOn; if (id) { await call('wikiGive', id, e.target.dataset.beeId, e.target.checked); loadWikis() } })
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.metaKey && !e.isComposing) { if (e.target.id === 'wk-text') { e.preventDefault(); $('#wk-main [data-act="wk-add"]').click() } else if (e.target.id === 'wk-body') { e.preventDefault(); WIKI_ACT['wk-save']() } } })
// Files dropped anywhere on the front of a wiki
const overWiki = e => view === 'wiki' && wk.id && !wk.edit && e.dataTransfer && [...e.dataTransfer.types].includes('Files') && e.target.closest && e.target.closest('#v-wiki')
document.addEventListener('dragover', e => { const on = overWiki(e), box = $('#wk-add'); if (on) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' } if (box) box.classList.toggle('drop', !!on) })
document.addEventListener('dragleave', e => { if (!e.relatedTarget && $('#wk-add')) $('#wk-add').classList.remove('drop') })
document.addEventListener('drop', e => { if (!overWiki(e)) return; e.preventDefault(); if ($('#wk-add')) $('#wk-add').classList.remove('drop'); wikiFiles([...e.dataTransfer.files]) })
