// Several Claude Code accounts. Claude Code keeps one sign-in per configuration folder (CLAUDE_CONFIG_DIR), so each account added here has a folder of its own.
// Everything else is shared with the usual folder through links: chats, settings, skills, plugins. So a chat goes on under another account.
// The sign-in itself is never read; `claude auth status` says whose it is. Accounts only change when the user picks one
const fs = require('fs'), path = require('path')
const { spawn, execFile } = require('child_process')

const MAKE = ['projects', 'plans', 'plugins', 'skills']          // Claude Code makes these itself when they are missing, and then the account would have its own
const SHARE = [...MAKE, 'settings.json', 'settings.local.json', 'CLAUDE.md', 'keybindings.json', 'agents', 'commands', 'rules', 'hooks', 'output-styles', 'themes', 'workflows', 'file-history', 'todos', 'tasks']
const TRUST = ['hasTrustDialogAccepted', 'hasCompletedProjectOnboarding', 'allowedTools', 'mcpServers', 'enabledMcpjsonServers', 'disabledMcpjsonServers']          // what the user said about a folder
const LOGIN_MS = 15 * 60000
const LINK = /https:\/\/(?:[\w-]+\.)*(?:claude\.ai|claude\.com|anthropic\.com)\/[^\s\x1b]+/

const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {})
const txt = (x, n = 120) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n) : '')
const full = v => v === true || (Array.isArray(v) ? v.length > 0 : Object.keys(obj(v)).length > 0)

// The folder Claude Code uses by itself. One the user set is kept, but not one of ours that came along from an earlier start
function usual(home, env, root) {
  const own = env.CLAUDE_CONFIG_DIR && !path.resolve(env.CLAUDE_CONFIG_DIR).startsWith(root + path.sep) ? env.CLAUDE_CONFIG_DIR : undefined
  return own ? { env: own, dir: own, json: path.join(own, '.claude.json') } : { env: undefined, dir: path.join(home, '.claude'), json: path.join(home, '.claude.json') }
}
// Links an account's folder to the usual one. A file that is really there stays as it is
function prepare(dir, base) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  for (const n of SHARE) {
    const from = path.join(base.dir, n), to = path.join(dir, n)
    try {
      if (MAKE.includes(n)) fs.mkdirSync(from, { recursive: true })
      if (!fs.existsSync(from)) continue
      let st = null
      try { st = fs.lstatSync(to) } catch {}
      if (st && st.isSymbolicLink()) { if (fs.readlinkSync(to) === from) continue; fs.unlinkSync(to) } else if (st && st.isDirectory()) fs.rmdirSync(to)          // only goes when it is empty
      else if (st) continue
      fs.symlinkSync(from, to)
    } catch {}
  }
  shareJson(dir, base)
}
// .claude.json holds who is signed in, so it cannot be a link: the MCP servers and the folders the user trusts are copied over
function shareJson(dir, base) {
  const read = f => JSON.parse(fs.readFileSync(f, 'utf8')), file = path.join(dir, '.claude.json'), mine = path.join(dir, 'hive.json')
  let from, had = {}, gone = []
  try { from = obj(read(base.json)) } catch { return }
  try { if (fs.existsSync(file)) had = obj(read(file)) } catch { return }          // being written just now
  try { gone = read(mine).mcp.filter(n => !obj(from.mcpServers)[n]) } catch {}
  const now = { ...had, mcpServers: { ...obj(had.mcpServers), ...obj(from.mcpServers) }, projects: { ...obj(had.projects) } }
  for (const n of gone) delete now.mcpServers[n]          // copied earlier, and the user has removed it since
  for (const k of ['hasCompletedOnboarding', 'lastOnboardingVersion', 'theme']) if (from[k] !== undefined && had[k] === undefined) now[k] = from[k]
  for (const [p, x] of Object.entries(obj(from.projects))) {
    const keep = Object.fromEntries(TRUST.filter(k => full(obj(x)[k])).map(k => [k, x[k]]))
    if (Object.keys(keep).length) now.projects[p] = { ...obj(now.projects[p]), ...keep }
  }
  const put = (f, o) => { fs.writeFileSync(f + '.tmp', JSON.stringify(o, null, 2), { mode: 0o600 }); fs.renameSync(f + '.tmp', f) }
  try { if (JSON.stringify(now) !== JSON.stringify(had)) put(file, now); put(mine, { mcp: Object.keys(obj(from.mcpServers)) }) } catch {}
}
// What `claude auth status` says: in, and whose it is. null when it says nothing that can be read
function parseWho(out) {
  let s = null
  try { s = JSON.parse(out) } catch {}
  if (!s || typeof s.loggedIn !== 'boolean') return null
  const plan = txt(s.subscriptionType, 20)
  return { in: s.loggedIn, email: txt(s.email), org: txt(s.orgName), plan: plan && plan[0].toUpperCase() + plan.slice(1), key: s.loggedIn && !s.email }
}

// h: root, home, cwd, settings(), save(), has() (is claude there), working() (rounds under way), changed() (show it again), switched()
function make(h) {
  const base = usual(h.home, process.env, h.root), S = h.settings
  const who = new Map(), asked = new Map(), bad = new Set()
  let going = null, note = ''                                 // going: a sign-in that waits for the browser
  const added = () => S().claudeAccounts || [], list = () => ['', ...added().map(x => x.id)], on = () => S().claudeOn || ''
  const dirOf = id => path.join(h.root, id), envOf = id => ({ ...process.env, CLAUDE_CONFIG_DIR: id ? dirOf(id) : base.env, ELECTRON_RUN_AS_NODE: undefined })
  const run = (id, args) => new Promise(done => execFile('claude', ['auth', ...args], { cwd: h.cwd, env: envOf(id), timeout: 20000 }, (_e, out) => done(String(out || ''))))
  const clean = id => { try { fs.rmSync(dirOf(id), { recursive: true, force: true }) } catch {} }          // the links go, not what they lead to
  const need = id => { if (!list().includes(id)) throw new Error('That account is no longer here') }

  // Whoever is chosen is what every Claude Code started from here on uses, also in a terminal inside the app
  function apply() {
    const dir = on() ? dirOf(on()) : base.env
    if (dir) process.env.CLAUDE_CONFIG_DIR = dir; else delete process.env.CLAUDE_CONFIG_DIR
  }
  function start() {
    S().claudeAccounts = added().filter(x => x && /^c[a-z0-9]+$/.test(x.id) && fs.existsSync(dirOf(x.id)))
    if (!S().claudeAccounts.length) delete S().claudeAccounts
    if (!list().includes(on())) delete S().claudeOn
    for (const x of added()) prepare(dirOf(x.id), base)
    apply()
    // left over from a sign-in that was open when the app was quit
    let there = []
    try { there = fs.readdirSync(h.root).filter(n => /^c[a-z0-9]+$/.test(n) && !list().includes(n)) } catch {}
    for (const n of there) run(n, ['logout']).then(() => clean(n))
  }
  async function look(id) {
    asked.set(id, Date.now())
    const w = parseWho(await run(id, ['status']))
    if (!w) return null
    who.set(id, w)
    const x = added().find(x => x.id === id)
    if (x && w.in && (x.email !== w.email || x.org !== w.org || x.plan !== w.plan)) { Object.assign(x, { email: w.email, org: w.org, plan: w.plan }); h.save() }
    h.changed()
    return w
  }
  const lookAll = old => h.has() && Promise.all(list().filter(id => Date.now() - (asked.get(id) || 0) >= old).map(look))
  function use(id) {
    need(id)
    if (id === on()) return
    if (id) { prepare(dirOf(id), base); S().claudeOn = id } else delete S().claudeOn
    note = ''; apply(); h.save(); h.switched()
  }
  // Signs in through the browser, as `claude auth login` does. No id: an account that is not here yet
  function signIn(id) {
    if (going) throw new Error('A sign-in is open already')
    if (!h.has()) throw new Error('Claude Code is not installed')
    const isNew = id === undefined, at = isNew ? 'c' + Date.now().toString(36) : (need(id), id)
    if (at) prepare(dirOf(at), base)
    const child = spawn('claude', ['auth', 'login'], { cwd: h.cwd, env: envOf(at), stdio: ['pipe', 'pipe', 'pipe'] }), me = going = { id: isNew ? null : id, child, url: '', stopped: false }
    let out = '', over = false
    const timer = setTimeout(() => child.kill(), LOGIN_MS)
    const hear = d => { out = (out + d).slice(-20000); const u = out.match(LINK); if (u && !me.url && /\s/.test(out.slice(u.index + u[0].length))) { me.url = u[0]; h.changed() } }
    for (const s of [child.stdout, child.stderr]) { s.setEncoding('utf8'); s.on('data', hear) }
    child.stdin.on('error', () => {})
    const end = async code => {
      if (over) return
      over = true; clearTimeout(timer)
      const w = code === 0 ? await look(at) : null, x = w && w.in ? w : null
      going = null
      if (x && isNew) {
        if (!who.has('')) await look('')
        const twin = list().find(i => { const o = who.get(i) || added().find(y => y.id === i); return o && o.email === x.email && o.org === x.org })
        if (twin !== undefined) { note = `${x.email || 'That account'} is here already. Choose another account on the page that opens`; await drop(at, true) } else {
          S().claudeAccounts = [...added(), { id: at, email: x.email, org: x.org, plan: x.plan }]; h.save(); h.signedIn(at)
        }
      } else if (x) { bad.delete(at); h.signedIn(at) } else {
        if (isNew) { who.delete(at); clean(at) }
        if (!me.stopped) note = 'The sign-in did not go through' + (/error|fail|invalid|expired/i.test(out) ? ': ' + txt(out.replace(/\x1b\[[\d;]*m/g, '').split('\n').filter(l => /error|fail|invalid|expired/i.test(l)).pop(), 160) : '')
      }
      h.changed()
    }
    child.on('error', () => end(1)); child.on('close', end)
    note = ''; h.changed()
  }
  const code = text => { if (going) going.child.stdin.write(txt(text, 2000) + '\n') }          // some pages show a code instead of coming back by themselves
  const cancel = () => { if (going) { going.stopped = true; going.child.kill() } }
  async function drop(id, unlisted) {
    if (!unlisted) {
      need(id)
      if (!id) throw new Error('This is the account of Claude Code itself. Sign out of it in Terminal: claude auth logout')
      if (h.working()) throw new Error('Wait until the bees at work are done')
      if (on() === id) use('')
      S().claudeAccounts = added().filter(x => x.id !== id)
      if (!S().claudeAccounts.length) delete S().claudeAccounts
      h.save()
    }
    who.delete(id); bad.delete(id); asked.delete(id)
    await run(id, ['logout'])
    clean(id); h.changed()
  }
  const shown = () => list().map(id => { const x = { ...added().find(y => y.id === id), ...who.get(id) }; return { id, email: x.email || '', org: x.org || '', plan: x.plan || '', key: !!x.key, on: id === on(), out: x.in === false || bad.has(id) } })
  return { start, list, on, envOf, ready: id => { if (id) prepare(dirOf(id), base) }, look, lookAll, use, signIn, code, cancel, drop, shown, signing: () => going && { id: going.id, url: going.url }, note: () => note, turnedAway: id => { bad.add(id); h.changed() }, fine: id => { if (bad.delete(id)) h.changed() } }
}

module.exports = { usual, prepare, parseWho, make }
