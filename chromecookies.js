// The user's sign-in for one site, copied out of their own browser into the browser of the bees. Only ever started by the user, from the menu of the Browser tab:
// macOS then asks them for leave to read the key that browser keeps its cookies under. A bee has no way to call this
'use strict'
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto')
const { execFile } = require('child_process')

// dir: under ~/Library/Application Support. key: the name of its entry in the Keychain, "<key> Safe Storage"
const BROWSERS = [{ name: 'Chrome', dir: 'Google/Chrome', key: 'Chrome' }, { name: 'Arc', dir: 'Arc/User Data', key: 'Arc' }, { name: 'Brave', dir: 'BraveSoftware/Brave-Browser', key: 'Brave' }, { name: 'Edge', dir: 'Microsoft Edge', key: 'Microsoft Edge' }]
const sh = (cmd, args, ms = 60000) => new Promise((ok, no) => execFile(cmd, args, { timeout: ms, maxBuffer: 64 << 20 }, (e, out) => (e ? no(e) : ok(String(out)))))

// Every profile of every browser found on this Mac → [{browser, profile, label, file, key}]
function sources(root = path.join(os.homedir(), 'Library/Application Support')) {
  const out = []
  for (const B of BROWSERS) {
    const dir = path.join(root, B.dir)
    let names = {}
    try { names = JSON.parse(fs.readFileSync(path.join(dir, 'Local State'), 'utf8')).profile.info_cache || {} } catch {}
    let dirs = []
    try { dirs = fs.readdirSync(dir).filter(d => d === 'Default' || /^Profile \d+$/.test(d)) } catch {}
    for (const d of dirs.sort((a, b) => (a === 'Default' ? -1 : b === 'Default' ? 1 : a.localeCompare(b, undefined, { numeric: true })))) {
      const file = [path.join(dir, d, 'Network', 'Cookies'), path.join(dir, d, 'Cookies')].find(f => fs.existsSync(f))
      if (file) out.push({ browser: B.name, profile: d, label: String((names[d] || {}).name || d).slice(0, 40), mail: String((names[d] || {}).user_name || '').slice(0, 60), file, key: B.key })
    }
  }
  // two profiles of one name are told apart by the account, or by their folder
  const twice = s => out.filter(x => x.browser === s.browser && x.label === s.label).length > 1
  return out.map(s => ({ ...s, label: out.filter(x => x.browser === s.browser).length > 1 ? `${s.browser} · ${s.label}${twice(s) ? ` (${s.mail || s.profile})` : ''}` : s.browser }))
}
// mail.google.com → google.com, shop.example.co.uk → example.co.uk: the cookies of a sign-in sit on the site, not on one of its hosts
function siteOf(host) {
  const h = String(host || '').toLowerCase().replace(/\.$/, '')
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) || /^[\d.]+$/.test(h)) return ''
  const p = h.split('.'), two = p.length > 2 && p[p.length - 1].length === 2 && /^(com?|net|org|gov|edu|ac|ne|or)$/.test(p[p.length - 2])
  return p.slice(-(two ? 3 : 2)).join('.')
}
const keyOf = pass => crypto.pbkdf2Sync(String(pass), 'saltysalt', 1003, 16, 'sha1')
// "v10" + AES-128-CBC. Since version 24 of the file the text is preceded by a hash of the host
function open(buf, key, version) {
  if (!buf.length) return ''
  if (buf.subarray(0, 3).toString() !== 'v10') throw new Error('kept in a way that is not known')
  const d = crypto.createDecipheriv('aes-128-cbc', key, Buffer.alloc(16, ' ')), out = Buffer.concat([d.update(buf.subarray(3)), d.final()])
  return (version >= 24 ? out.subarray(32) : out).toString('utf8')
}
const seal = (text, key, version, host = '') => { const c = crypto.createCipheriv('aes-128-cbc', key, Buffer.alloc(16, ' ')); return Buffer.concat([Buffer.from('v10'), c.update(Buffer.concat([version >= 24 ? crypto.createHash('sha256').update(host).digest() : Buffer.alloc(0), Buffer.from(text)])), c.final()]) }          // the other way round, for the tests
const password = key => sh('/usr/bin/security', ['find-generic-password', '-w', '-s', `${key} Safe Storage`, '-a', key], 120000).then(s => s.replace(/\n$/, ''), () => { throw new Error('macOS did not give the key. Nothing was copied') })

// → [{name, value, domain ('' = only that host), host, path, secure, httpOnly, expirationDate?, sameSite}] for the site of that host
async function cookies(src, host, o = {}) {
  const site = siteOf(host)
  if (!site) throw new Error('This page has no site to sign in to')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hive-ck-')), db = path.join(tmp, 'c')
  try {
    fs.copyFileSync(src.file, db)          // the browser may have it open
    for (const x of ['-wal', '-journal']) if (fs.existsSync(src.file + x)) fs.copyFileSync(src.file + x, db + x)
    const q = sql => sh('/usr/bin/sqlite3', ['-json', db, sql]).then(s => (s.trim() ? JSON.parse(s) : []))
    const rows = await q(`select host_key h, name n, path p, hex(encrypted_value) e, value v, expires_utc x, is_secure s, is_httponly o, samesite m from cookies where host_key = '${site}' or host_key = '.${site}' or host_key like '%.${site}'`)
    if (!rows.length) return []
    const version = +((await q("select value v from meta where key = 'version'"))[0] || {}).v || 0
    const key = keyOf(o.password !== undefined ? o.password : await password(src.key)), now = Date.now() / 1000, out = []
    for (const r of rows) {
      let value
      try { value = r.e ? open(Buffer.from(r.e, 'hex'), key, version) : String(r.v || '') } catch { continue }
      const exp = r.x ? r.x / 1e6 - 11644473600 : 0
      if (exp && exp < now) continue
      out.push({ name: r.n, value, host: r.h.replace(/^\./, ''), domain: r.h.startsWith('.') ? r.h : '', path: r.p || '/', secure: !!r.s, httpOnly: !!r.o, ...(exp ? { expirationDate: exp } : {}), sameSite: { 0: 'no_restriction', 1: 'lax', 2: 'strict' }[r.m] || 'unspecified' })
    }
    if (!out.length) throw new Error('The cookies could not be read')
    return out
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
}
module.exports = { sources, siteOf, keyOf, open, seal, cookies }
