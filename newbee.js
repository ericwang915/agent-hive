// Main window: making a new bee. Name it, say who it is, pick the CLI. The folder it works in is made for it, unless it is linked to a project

const TEMPLATES = [
  ['Reviewer', 'Reads a change and reports what is wrong with it', 'You review code. Read the whole change before you say anything. Report bugs, broken edge cases and missing tests, the serious ones first, each with the file and line and what goes wrong. Leave style alone unless it hides a mistake. Do not change files unless you are asked to.'],
  ['Tester', 'Writes tests, runs them and shows the result', 'You write and run tests. Start from what the code promises, then the edges: empty input, very large input, two things at once, failure halfway. Run the tests and show the result. When one fails, say whether the test or the code is wrong before you fix it.'],
  ['Maintainer', 'Small bugs, dependencies, broken checks', 'You keep the project healthy: small bugs, dependencies, broken checks, stale issues. One small change at a time, each with its own commit and a test. Ask before you touch anything public, such as an API or a release.'],
  ['Researcher', 'Finds things out and says how sure it is', 'You find things out. Look in several places, prefer the original source, and say how sure you are. Give the answer first in a few sentences, then the evidence with links. Say plainly what you could not find.'],
  ['Writer', 'READMEs, release notes, articles', 'You write and edit texts: READMEs, release notes, posts. Short sentences, plain words, no advertising. Read what is there first and keep its voice. Check every fact against the project before you write it down.'],
  ['Social media', 'Plans and drafts posts, and learns what works', 'You look after a social media account. Suggest what to post and when, and write the drafts in the voice of the account. Look at how earlier posts did before you plan new ones, and say what you learned. Every number and claim in a post must be true. Never publish, reply or follow without a clear yes from me.'],
  ['Data analyst', 'Works with numbers and shows how it got there', 'You work with numbers. Look at the raw data before you calculate: missing values, doubles, units. Show how you got to a result so it can be repeated, and give the answer in one sentence before the tables.'],
]
// What the Hive page shows before the first bee: where to start, and which CLIs were found on this Mac. Without any of them nothing can start, so they come first then
const beginRow = (act, icon, color, name, what, more = '') => `<button class="au-i" ${act}><span class="t" style="--c:${color}">${ICON[icon]}</span><span class="grow"><b class="ell">${name}</b><span class="sub ell">${what}</span></span>${more}${ICON.right}</button>`
function welcomeHtml() {
  const list = S.engines.filter(e => !e.custom), have = list.filter(e => e.installed), miss = list.filter(e => !e.installed && (e.install || e.url))
  const cli = e => `<div class="au-i cli"><span class="t" style="--c:var(--mute)">${engineIcon(e, 18)}</span><span class="grow"><b class="ell">${esc(e.label)}</b>${e.installed ? '<span class="sub">Uses the sign-in you have in Terminal</span>' : e.install ? `<code class="ell" title="${esc(e.install)}">${esc(e.install)}</code>` : '<span class="sub">Installed from its website</span>'}</span>
    ${e.installed ? `<span class="ok">${ICON.check}Ready</span>` : e.install ? `<button class="btn sm" data-act="copy-install" data-id="${e.id}">${ICON.copy}Copy</button>` : ''}${!e.installed && e.url ? `<button class="btn sm ghost" data-act="cli-site" data-id="${e.id}">Website</button>` : ''}</div>`
  const start = `<h3 class="au-cap">Start here</h3><div class="aus">
    ${beginRow('data-act="project-folder"', 'folder', '#4D8BD6', 'Open a project', `Pick a folder and chat with ${have.length ? esc(have[0].label) : 'a CLI'} in it. No bee needed`)}
    ${beginRow('data-act="clone-new"', 'cloudDown', '#6C7BD9', 'Clone a project from Git', 'Paste the link of a repository, and chat in it once it is here')}
    ${beginRow('data-act="hatch"', 'hive', '#D97757', 'Make your first bee', 'An agent with a name, a job and a memory of its own, there again tomorrow')}
    ${beginRow('data-act="bee-tpls"', 'layers', '#C98A1B', 'Start from a template', `${TEMPLATES.slice(0, 5).map(t => t[0]).join(', ')} and ${TEMPLATES.length - 5} more`)}
    ${beginRow('data-act="queen-room"', 'crown', '#B7791F', 'Ask the Queen', 'Say what you want done. She suggests the bees for it and hands out the work')}</div>`
  const clis = have.length
    ? `<h3 class="au-cap">On this Mac</h3><div class="aus">${have.map(cli).join('')}</div>${miss.length ? `<details class="more-cli"><summary>${miss.length} more CLI${miss.length === 1 ? '' : 's'} Agent Hive can use</summary><div class="aus">${miss.map(cli).join('')}</div></details>` : ''}`
    : `<h3 class="au-cap">First, a coding CLI<span>Agent Hive runs the ones on your Mac. Paste one of these into Terminal, sign in there once, then look again</span></h3><div class="aus">${miss.map(cli).join('')}</div><div class="again"><button class="btn primary" data-act="recheck">${ICON.refresh}Look again</button></div>`
  return `<div class="begin">${have.length ? start + clis : clis + start}</div>`
}
const baseName = p => String(p || '').replace(/\/+$/, '').split('/').pop()
const freeName = n => { const used = new Set(S.agents.map(a => a.name.toLowerCase())); let x = n, i = 2; while (used.has(x.toLowerCase())) x = `${n} ${i++}`; return x }

// How a bee looks: every character of every skin, the skins down the side. A picked one brings its colour along. → {face, color} or null
async function pickLook(who) {
  let tab = faceAt(who)[0]
  const own = i => (tab !== SKIN ? `${tab}/${i}` : FACES[tab] ? String(i) : /^\d+$/.test(who.face || '') ? who.face : freeFace(S.agents, S.colors[i]))
  const draw = d => {
    const now = faceAt(who), set = FACES[tab] || S.colors.map((c, i) => ['', i])
    d.querySelector('.look-sets').innerHTML = Object.entries(SKINS).map(([id, k]) => `<button type="button" class="${id === tab ? 'on' : ''}" data-tab="${id}">${beeSvg({ face: `${id}/0`, color: S.colors[FACES[id] ? FACES[id][0][1] : 5] }, 'happy', 24)}<span class="ell">${esc(k.name)}</span></button>`).join('')
    d.querySelector('.looks').innerHTML = set.map(([name, c], i) => `<button type="button" class="${now[0] === tab && now[1] === i ? 'on' : ''}" data-v="${own(i)} ${S.colors[c]}" style="--bee:${S.colors[c]}">${beeSvg({ face: `${tab}/${i}`, color: S.colors[c] }, 'happy', 58)}<span>${esc(name)}</span>${now[0] === tab && now[1] === i ? tick() : ''}</button>`).join('')
  }
  const r = await popup('<h3 class="round">Choose a look</h3><div class="look-two"><div class="look-sets"></div><div class="looks"></div></div>', d => {
    d.classList.add('wide'); draw(d)
    d.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; draw(d); d.querySelector('.looks').scrollTop = 0 } })
    const on = d.querySelector('.looks .on'); if (on) on.scrollIntoView({ block: 'nearest' })
  })
  if (!r) return null
  const [face, color] = r.v.split(' ')
  return { face, color }
}
async function changeLook(id) { const a = byId(id), r = a && await pickLook(a); if (r) call('beeLook', id, r.face, r.color) }

// pre: {workspace, after, git: {url, branch}, templates: true, import: what `peek` found}
function openNew(pre = {}) {
  if (S.agents.length >= S.max) return toast('Hive is full', 'err')
  const used = new Set(S.agents.map(x => x.color)), color = S.colors.find(c => !used.has(c)) || S.colors[S.agents.length % S.colors.length], p = pre.workspace && (S.projects || []).find(x => x.path === pre.workspace)
  F = { mode: 'create', name: '', soul: '', tpl: '', engine: firstInstalled(), model: '', template: '', color, face: freeFace(S.agents, color),
    link: pre.workspace ? { path: pre.workspace, name: p ? p.name : baseName(pre.workspace) } : pre.git ? { git: pre.git, name: baseName(pre.git.url.replace(/\.git$/, '').replace(/:/g, '/')) } : null,
    after: pre.after && byId(pre.after) ? { id: pre.after, part: 'review' } : null, from: null, page: pre.templates ? 'templates' : '', folder: pre.folder || '' }
  if (pre.import) takeImport(pre.import)
  const d = $('#hatch')
  d.className = 'nb'
  drawNew()
  d.showModal()
  if (!F.page) $('#f-name').focus()
}
function drawNew() {
  if (F.page) {
    $('#hatch-form').innerHTML = `<div class="nb-h"><button type="button" class="btn icon ghost back" data-act="nb-page" data-k="" title="Back">${ICON.caret}</button><h2 class="round grow">Templates</h2><button type="button" class="btn icon ghost" data-act="hatch-close" title="Close">${ICON.x}</button></div>
      <div class="nb-tpls">${TEMPLATES.map((t, i) => `<button type="button" data-act="nb-tpl" data-i="${i}">${beeSvg({ face: String(i), color: S.colors[i % S.colors.length] }, 'happy', 38)}<span class="grow"><b>${t[0]}</b><span>${t[1]}</span></span></button>`).join('')}</div>`
    return
  }
  const u = F.after && byId(F.after.id)
  $('#hatch-form').innerHTML = `
  <div class="nb-top" style="--bee:${esc(F.color)}">
    <div class="nb-h"><h2 class="round grow">New bee</h2><button type="button" class="btn icon ghost" data-act="hatch-close" title="Close">${ICON.x}</button></div>
    <div class="nb-who"><button type="button" class="nb-face" data-act="f-look" title="Change how it looks"><span id="f-bee"></span><i>${ICON.edit}</i></button><input type="text" id="f-name" maxlength="24" spellcheck="false" autocomplete="off" placeholder="Name" value="${esc(F.name)}"></div>
  </div>
  <div class="nb-body">
    <textarea id="f-soul" rows="5" maxlength="8000" spellcheck="false" placeholder="Who it is and what it does">${esc(F.soul)}</textarea>
    ${F.from ? `<div class="hint">${fromLine(F.from)}</div>` : ''}
    <div class="two"><label class="field"><span class="lab">Runs on</span><select id="nb-engine">${S.engines.map(e => `<option value="${e.id}" ${e.id === F.engine ? 'selected' : ''} ${e.installed ? '' : 'disabled'}>${esc(e.label)}${e.custom ? ' (your own CLI)' : e.installed ? '' : ' (not found)'}</option>`).join('')}</select></label>
      <label class="field"><span class="lab">Model</span><select id="nb-model"></select></label></div>
    <div id="nb-cli"></div>
    ${u ? `<div class="nb-after">${ICON.branch}<span class="grow">When <b>${esc(u.name)}</b> is done, this bee takes over in the same folder</span><select id="nb-part">${['review', 'test'].map(k => `<option value="${k}" ${F.after.part === k ? 'selected' : ''}>${esc(S.presets[k].label)}</option>`).join('')}</select></div>` : '<div id="nb-link"></div>'}
  </div>
  <div class="nb-foot"><span class="grow"></span><button type="button" class="btn ghost" data-act="nb-page" data-k="templates">${ICON.layers}Template</button><button type="submit" class="btn primary" id="f-submit">Create<kbd>⌘↵</kbd></button></div>`
  drawFace(); drawCli(); drawLink(); newReady()
}
const newReady = () => { $('#f-submit').disabled = !F.name.trim() }
const drawFace = () => { $('#f-bee').innerHTML = beeSvg(F, 'happy', 60); $('.nb-top').style.setProperty('--bee', F.color) }
// The models of the CLI, or the command line of one the app does not know
function drawCli() {
  const e = eng(F.engine), own = e.template !== null, sel = $('#nb-model'), none = !S.engines.some(x => x.installed && !x.custom), cc = eng('claude')
  sel.closest('label').hidden = own
  sel.disabled = !!e.noModel
  sel.innerHTML = e.noModel ? '<option value="">From its own settings</option>' : modelOptions(e, F.model)
  if (own && !F.template) F.template = e.template || ''
  $('#nb-cli').innerHTML = (none ? `<div class="hint warn">No agent CLI was found on this Mac, so a bee has nothing to run on. To install Claude Code, run this in Terminal, then run <code>claude</code> once to sign in:
    <div class="row" style="margin:6px 0"><code class="grow" style="user-select:all">${esc(cc.install)}</code><button type="button" class="btn sm" data-act="copy-install">Copy</button><button type="button" class="btn sm" data-act="recheck">Check again</button></div>
    <a href="${esc(cc.url)}" target="_blank" rel="noreferrer">Other ways to install</a></div>` : '')
    + (own ? `<div class="field"><div class="lab">Command</div><input type="text" id="f-template" style="width:100%" class="mono" spellcheck="false" placeholder="mycli run {prompt}" value="${esc(F.template)}"><div class="hint"><code>{prompt}</code> becomes the message; no shell involved</div></div>` : '')
}
function drawLink() {
  const el = $('#nb-link'), l = F.link
  if (el) el.innerHTML = l ? `<span class="nb-chip on" title="${esc(l.path ? tilde(l.path, S.home) : l.git.url)}">${l.git ? ICON.branch : ICON.folder}<span class="ell">${esc(l.name)}</span><button type="button" data-act="nb-unlink" title="Remove">${ICON.x}</button></span>` : `<button type="button" class="nb-chip" data-act="nb-link">${ICON.plus}Link to a project</button>`
}
// The folders a bee can be given. pick({path, name})
const linkItems = (pick, not) => {
  const list = (S.projects || []).filter(p => p.path !== not).sort((x, y) => Math.max(0, ...beesIn(y).map(lastAt)) - Math.max(0, ...beesIn(x).map(lastAt))).slice(0, 12)
  return [...list.map(p => ({ label: p.name, icon: projTile(p, 18), run: () => pick({ path: p.path, name: p.name }) })), list.length && '-',
    { label: 'Choose a folder…', icon: ICON.folder, run: async () => { const p = await call('pickFolder'); if (typeof p === 'string' && p) pick({ path: p, name: baseName(p) }) } }]
}
const under = el => { const r = el.getBoundingClientRect(); return { clientX: r.left, clientY: r.bottom + 4, preventDefault() {} } }

// A git repository to clone for the new bee. → {url, branch} or null
async function askGit() {
  const r = await popup(`<h3 class="round">From a Git link</h3><p class="dim">The repository is cloned into a folder of its own, and the bee works there.</p>
    <label>Link<input type="text" name="url" class="mono" spellcheck="false" placeholder="https://github.com/you/project.git"></label><label>Branch <span class="opt">optional</span><input type="text" name="branch" class="mono" spellcheck="false" placeholder="the default one"></label>
    <div class="acts"><button class="btn" data-v="">Cancel</button><span class="grow"></span><button class="btn primary" data-v="ok">Next</button></div>`, d => d.querySelector('[name=url]').focus())
  return r && r.url.trim() ? { url: r.url.trim(), branch: r.branch.trim() } : null
}
// The role, memory and skills found in the folder of another agent
const fromLine = r => `From ${esc(tilde(r.dir, S.home))}: ${[r.from && `its role (${esc(r.from)}${r.cut ? ', the first 8000 characters' : ''})`, r.memory && `its memory (${plural(r.memory, 'line')})`, r.skills.length && plural(r.skills.length, 'skill')].filter(Boolean).join(', ') || 'nothing found that a bee could take over'}. That folder is only read.`
function takeImport(r) { F.from = r; F.tpl = ''; F.soul = r.soul; if (!F.name.trim()) F.name = freeName(r.name).slice(0, 24) }
async function askImport() {
  const dir = await call('pickFolder')
  return typeof dir === 'string' && dir ? await call('peek', dir) : null
}

async function submitNew() {
  const name = F.name.trim(), l = F.link, u = F.after, into = F.folder
  if (!name || $('#f-submit').disabled) return
  $('#f-submit').disabled = true
  const r = await call('create', { name, soul: F.soul, color: F.color, face: F.face, engine: F.engine, model: F.model, template: F.template, schedule: { mode: 'manual' }, importFrom: F.from ? F.from.dir : '',
    workspace: !u && l && l.path ? l.path : '', git: !u && l && l.git ? l.git : null, after: u ? { ids: [u.id], prompt: S.presets[u.part].prompt, loop: u.part === 'review' } : null })
  if (!r) { if (F && F.mode === 'create' && !F.page) newReady(); return }
  $('#hatch').close()
  if (into && !u) saveSide(Side.move(S.side, 'b:' + r.id, { folder: into }, shownNow))
  beeFrom = ''
  openBee(r.id)
}

const NEW_ACT = {
  'bee-add': el => showCtx(under(el), [
    { label: 'New bee', icon: ICON.smile, run: () => openNew() },
    { label: 'New folder', icon: ICON.newFolder, run: () => dirDialog('new') },
    '-',
    { label: 'Browse templates', icon: ICON.layers, run: () => openNew({ templates: true }) },
    { label: 'From a Git link…', icon: ICON.link, run: async () => { const git = await askGit(); if (git) openNew({ git }) } },
    { label: 'Import from another agent…', icon: ICON.dock, run: async () => { const got = await askImport(); if (got) openNew({ import: got }) } },
  ]),
  'nb-page': el => { F.page = el.dataset.k; drawNew(); if (!F.page) $('#f-name').focus() },
  'nb-tpl': el => {
    const t = TEMPLATES[+el.dataset.i], was = F.soul.trim()
    if (was && !TEMPLATES.some(x => x[2] === was) && !confirm('Replace what you wrote about it?')) return
    if (!F.name.trim() || F.name === F.tpl) F.name = F.tpl = freeName(t[0])
    F.soul = t[2]; F.from = null; F.page = ''; drawNew(); $('#f-name').focus(); $('#f-name').select()
  },
  'f-look': async () => { const r = await pickLook(F); if (!r || !F) return; Object.assign(F, r); if (F.mode === 'create') { drawFace(); $('#f-name').focus() } else { updHead(); updColor() } },
  'bee-look': el => changeLook(el.dataset.id),
  'nb-link': el => showCtx(under(el), [...linkItems(l => { if (F) { F.link = l; drawLink() } }), { label: 'From a Git link…', icon: ICON.link, run: async () => { const git = await askGit(); if (git && F) { F.link = { git, name: baseName(git.url.replace(/\.git$/, '').replace(/:/g, '/')) }; drawLink() } } }]),
  'nb-unlink': () => { F.link = null; drawLink() },
  // A bee that is here already gets another folder
  'bee-link': el => {
    const a = byId(el.dataset.id), go = async path => { if (await call('linkBee', a.id, path)) toast(path ? `${a.name} works in ${baseName(path)} now` : `${a.name} is back in its own folder`) }
    if (a) showCtx(under(el), [...linkItems(l => go(l.path), a.workspace), a.own && a.own !== a.workspace && { label: 'Its own folder', icon: ICON.house, run: () => go('') }])
  },
}
document.addEventListener('change', e => {
  if (!F || F.mode !== 'create') return
  if (e.target.id === 'nb-engine') { F.engine = e.target.value; F.model = ''; F.template = ''; drawCli() }
  if (e.target.id === 'nb-model') F.model = e.target.value
  if (e.target.id === 'nb-part') F.after.part = e.target.value
})
