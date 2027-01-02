// Pure logic: what the Changes tab shows beside the files themselves (where the branch stands, its commits), and what its buttons do:
// push, pull, another branch, one file back. Also cloning, and the list of every branch. No Electron dependency
'use strict'
const fs = require('fs'), path = require('path'), { execFile, spawn } = require('child_process'), core = require('./core')
const ask = (dir, ...args) => core.gitAsync(dir, args), maybe = (dir, ...args) => ask(dir, ...args).catch(() => '')
const MAX_DIFF = 400000, SHA = /^[0-9a-f]{7,64}$/

// What git said when it went wrong, for the user. Most of it is one of a few things
const OUT = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: 'ssh -o BatchMode=yes' }
function whyNot(err, other) {
  const lines = String(err).split(/[\r\n]+/).map(l => l.trim()).filter(Boolean), line = lines.find(l => /^(fatal|error|!)/.test(l)) || lines.pop() || other || 'Git stopped'
  return /could not read Username|terminal prompts disabled|Authentication failed|HTTP 40[13]/i.test(err) ? 'The server asks for a sign-in. Check the link. For a private repository on GitHub, run gh auth login in the Terminal once, or use the SSH link'
    : /Permission denied \(publickey|Host key verification failed/i.test(err) ? 'The server does not know the SSH key of this Mac. Add it there, or use the https link'
    : /Repository not found|does not appear to be a git repository|not found: did you run|repository .* does not exist/i.test(err) ? 'There is no repository at that link, or you may not see it'
    : /Could not resolve host|unable to access|Connection (timed out|refused)/i.test(err) ? 'The server cannot be reached'
    : /non-fast-forward|fetch first|\[rejected\]/.test(err) ? 'The server has commits that are not here yet. Pull first' : /Not possible to fast-forward|diverg/i.test(err) ? 'Both sides have new commits. Ask the bee to bring them together' : line.replace(/^(fatal|error): /, '').replace(/^./, c => c.toUpperCase()).slice(0, 300)
}
// Talks to a server: never asks for a password, and gives up after two minutes
const far = (dir, args) => new Promise((resolve, reject) => execFile('git', args, { cwd: dir, env: OUT, timeout: 120000, maxBuffer: 16 << 20 }, (e, out, err) => (e ? reject(new Error(whyNot(err, e.message))) : resolve(String(out).trim()))))

// A repository for a new project. say(what, percent) follows it. → {done: a promise, stop()}. Git takes away what it made when it fails or is stopped
const STEPS = { 'Receiving objects': 'Downloading', 'Resolving deltas': 'Unpacking', 'Updating files': 'Writing files' }
function clone(url, dir, say) {
  let text = '', stopped = false
  const child = spawn('git', ['clone', '--progress', '--', url, dir], { env: OUT, stdio: ['ignore', 'ignore', 'pipe'], detached: true })          // a group of its own, so that stopping it also stops the part that talks to the server
  child.stderr.on('data', b => { text = (text + b).slice(-8000); const m = [...String(b).matchAll(/(Receiving objects|Resolving deltas|Updating files):\s+(\d+)%/g)].pop(); if (m) say(STEPS[m[1]], +m[2]) })
  return { stop: () => { stopped = true; try { process.kill(-child.pid, 'SIGTERM') } catch {} }, done: new Promise((resolve, reject) => { child.on('error', reject); child.on('close', code => (code === 0 ? resolve() : reject(Object.assign(new Error(stopped ? 'Stopped' : whyNot(text)), { stopped })))) }) }
}
// owner/name is short for the one on GitHub
const linkOf = s => { s = String(s || '').trim().replace(/^git clone\s+/, '').replace(/\/+$/, ''); return /^[\w-]+\/[\w.-]+$/.test(s) ? `https://github.com/${s.replace(/\.git$/, '')}.git` : s }
const nameIn = url => url.replace(/\/+$/, '').replace(/\.git$/, '').split(/[/:]/).pop().replace(/^[.-]+/, '').slice(0, 60)

// What a branch is measured against: for a branch of a bee's own the one it goes back into, else the server's default branch, else main
async function baseOf(dir, branch, home) {
  if (home) return home
  const def = await maybe(dir, 'symbolic-ref', '--short', '-q', 'refs/remotes/origin/HEAD')
  if (def) return def
  for (const b of ['origin/main', 'origin/master', 'main', 'master']) if (b !== branch && await maybe(dir, 'rev-parse', '--verify', '-q', b)) return b
  return ''
}
// → {up: 'origin/x' or '', upAhead, upBehind, base, ahead: commits since the base, behind, log: [{id, short, subject, t}]}
async function where(dir, branch, home) {
  const count = async ref => (await maybe(dir, 'rev-list', '--left-right', '--count', `${ref}...HEAD`)).split(/\s+/).map(Number)
  const [up, base] = await Promise.all([maybe(dir, 'rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'), baseOf(dir, branch, home)])
  const [[upBehind = 0, upAhead = 0], [behind = 0, ahead = 0]] = await Promise.all([up ? count(up) : [], base ? count(base) : []])
  const log = (await maybe(dir, 'log', '-30', '--format=%H%x1f%h%x1f%ct%x1f%s', ahead ? `${base}..HEAD` : 'HEAD')).split('\n').filter(Boolean).map(l => { const [id, short, t, ...s] = l.split('\x1f'); return { id, short, t: +t * 1000, subject: s.join('\x1f') } })
  return { up, upAhead, upBehind, base, ahead, behind, log }
}

// The two ends of what is shown. scope: 'all' (everything since the base), the id of a commit, or '' (what is not committed)
async function span(dir, scope, o) {
  const head = o.head || core.EMPTY_TREE
  if (scope === 'all' && o.base) return { scope, from: await maybe(dir, 'merge-base', o.base, 'HEAD') || head, to: o.snap }
  if (SHA.test(scope)) { const to = await maybe(dir, 'rev-parse', '--verify', '-q', `${scope}^{commit}`); if (to) return { scope, from: await maybe(dir, 'rev-parse', '--verify', '-q', `${to}^`) || core.EMPTY_TREE, to } }
  return { scope: scope === 'all' ? 'all' : '', from: head, to: o.snap }
}
const names = text => { const l = text.split('\0'), out = []; for (let i = 0; i < l.length - 1; i += 2) { const st = l[i][0]; if (st === 'R' || st === 'C') { out.push({ st, was: l[i + 1], file: l[i + 2] }); i++ } else out.push({ st, file: l[i + 1] }) } return out }
function counts(text) {
  const l = text.split('\0'), by = new Map()
  for (let i = 0; i < l.length; i++) { const m = /^(-|\d+)\t(-|\d+)\t([^]*)$/.exec(l[i]); if (!m) continue; const file = m[3] || l[i += 2]; by.set(file, m[1] === '-' ? { add: null, del: null, binary: true } : { add: +m[1], del: +m[2], binary: false }) }
  return by
}
const changed = async (dir, from, to) => names(await ask(dir, 'diff', '--name-status', '-z', from, to, '--', '.'))
// → {files: [{file, st, was, add, del, binary}], diff}, the files named as seen from the top of the repo
async function diffOf(dir, from, to) {
  const [list, nums, diff] = await Promise.all([changed(dir, from, to), ask(dir, 'diff', '--numstat', '-z', from, to, '--', '.'), ask(dir, 'diff', from, to, '--', '.')]), by = counts(nums)
  return { files: list.map(x => ({ ...x, ...(by.get(x.file) || { add: 0, del: 0, binary: false }) })), diff: diff.slice(0, MAX_DIFF) }
}

// Every branch, the newest first: [{ref, name, remote: '' for one on this Mac, t, at: the folder it is open in}]
async function refs(dir) {
  const from = (await maybe(dir, 'remote')).split('\n').filter(Boolean).sort((a, b) => b.length - a.length)
  return (await maybe(dir, 'for-each-ref', '--sort=-committerdate', '--count=1000', '--format=%(refname)%1f%(committerdate:unix)%1f%(worktreepath)%1f%(symref)', 'refs/heads', 'refs/remotes')).split('\n').filter(Boolean).map(l => {
    const [ref, t, at, alias] = l.split('\x1f'), short = ref.replace(/^refs\/(heads|remotes)\//, ''), remote = ref.startsWith('refs/remotes/') ? from.find(r => short.startsWith(r + '/')) || short.split('/')[0] : ''
    return alias ? null : { ref: short, name: remote ? short.slice(remote.length + 1) : short, remote, t: +t * 1000, at }
  }).filter(Boolean)
}
const branches = async dir => (await maybe(dir, 'for-each-ref', '--sort=-committerdate', '--count=40', '--format=%(refname:short)', 'refs/heads')).split('\n').filter(Boolean)
const nameOf = async dir => { const b = await maybe(dir, 'symbolic-ref', '--short', '-q', 'HEAD'); if (!b) throw new Error('This folder is not on a branch'); return b }
async function push(dir) {
  const b = await nameOf(dir), to = await maybe(dir, 'config', `branch.${b}.remote`) || 'origin'
  if (!await maybe(dir, 'remote', 'get-url', to)) throw new Error('This repo has no server to push to')
  await far(dir, ['push', '-u', to, b])
  return { branch: b, to }
}
const pull = async dir => { await nameOf(dir); await far(dir, ['pull', '--ff-only']) }
const fetch = (dir, all) => far(dir, ['fetch', '--prune', ...(all ? ['--all'] : [])])
async function switchTo(dir, name, make) {
  name = String(name || '').trim()
  if (!name || name.startsWith('-') || !await maybe(dir, 'check-ref-format', '--branch', name)) throw new Error('That is not a name for a branch')
  await far(dir, make ? ['switch', '-c', name] : ['switch', name])
}
// One file as it was at the last commit. → a path that commit does not have, for the caller to put in the Trash, or ''
async function back(dir, file, was) {
  const top = await ask(dir, 'rev-parse', '--show-toplevel'), ok = f => { const p = path.resolve(top, String(f || '')); if (p === top || !p.startsWith(top + path.sep) || p.startsWith(path.join(top, '.git') + path.sep)) throw new Error('Not a file of this repo'); return p }
  const p = ok(file), had = f => maybe(top, 'ls-tree', '-r', '--name-only', 'HEAD', '--', `:(literal)${f}`), restore = async f => { await ask(top, 'reset', '-q', 'HEAD', '--', `:(literal)${f}`).catch(() => {}); await ask(top, 'checkout', 'HEAD', '--', `:(literal)${f}`) }
  if (was) { ok(was); if (await had(was)) await restore(was) }
  if (await had(file)) { await restore(file); return '' }
  await maybe(top, 'rm', '-q', '--cached', '--ignore-unmatch', '--', `:(literal)${file}`)
  return fs.existsSync(p) ? p : ''
}
const init = dir => ask(dir, 'init', '-q', '-b', 'main')

module.exports = { clone, linkOf, nameIn, refs, baseOf, where, span, diffOf, changed, branches, push, pull, fetch, switchTo, back, init }
