// What is left of the plan behind each CLI. Every CLI is asked itself, in a way that never calls a model: so it costs nothing, and the sign-in stays with the CLI.
// They say how much of a limit is used, not how many tokens that is. An answer is {plan, rows: [{of, name, left, resets}]}: of is the models the limit is for
// ('' for all), left a percentage, resets when it starts afresh (ms, 0 when not said)
'use strict'
const { spawn, execFile } = require('child_process')

const txt = (x, n = 40) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n) : '')
const left = used => Math.round(Math.max(0, Math.min(100, 100 - used)) * 10) / 10
const time = t => { const ms = typeof t === 'number' ? t * 1000 : Date.parse(t); return ms > 0 ? ms : 0 }
const span = min => (min === 10080 ? 'Week' : min % 1440 === 0 ? `${min / 1440} day${min === 1440 ? '' : 's'}` : min % 60 === 0 ? `${min / 60} hour${min === 60 ? '' : 's'}` : `${min} min`)
const some = (plan, rows) => (rows.length ? { plan, rows: rows.slice(0, 12) } : null)

// Claude Code: get_usage
function claude(r) {
  const l = (r && r.rate_limits) || {}, rows = [], row = (of, name, used, resets) => { if (Number.isFinite(used)) rows.push({ of, name, left: left(used), resets: time(resets) }) }
  for (const x of Array.isArray(l.limits) ? l.limits : []) {
    const name = { session: '5 hours', weekly: 'Week' }[x && x.group], m = x && x.scope && x.scope.model
    if (name && (!x.scope || m)) row(txt(m && m.display_name), name, Number.isFinite(x.percent_precise) ? x.percent_precise : x.percent, x.resets_at)
  }
  if (!rows.length) for (const [k, of, name] of [['five_hour', '', '5 hours'], ['seven_day', '', 'Week'], ['seven_day_opus', 'Opus', 'Week'], ['seven_day_sonnet', 'Sonnet', 'Week']]) if (l[k]) row(of, name, l[k].utilization, l[k].resets_at)
  const plan = txt(r && r.subscription_type, 20)
  return some(plan && plan[0].toUpperCase() + plan.slice(1), rows)
}
// Antigravity: agy usage --json
function agy(r) {
  const rows = []
  for (const g of (((r || {}).command || {}).data || {}).groups || []) for (const b of (g && g.buckets) || []) {
    const name = { '5h': '5 hours', weekly: 'Week' }[b && b.window]
    if (name && Number.isFinite(b.remaining_fraction)) rows.push({ of: txt(g.name).replace(/ models$/i, ''), name, left: left(100 - b.remaining_fraction * 100), resets: time(b.reset_time) })
  }
  return some('', rows.sort((a, b) => (a.of === b.of ? (a.name === 'Week') - (b.name === 'Week') : 0)))
}
// Codex: account/rateLimits/read
function codex(r) {
  const l = (r && r.rateLimits) || {}, plan = txt(l.planType, 20), rows = []
  for (const w of [l.primary, l.secondary]) if (w && Number.isFinite(w.usedPercent)) rows.push({ of: '', name: w.windowDurationMins > 0 ? span(w.windowDurationMins) : 'Limit', left: left(w.usedPercent), resets: time(w.resetsAt) })
  return some(plan && plan[0].toUpperCase() + plan.slice(1), rows)
}

const ASK = {
  async claude(cmd, cwd, env) { let got = null; await require('./models').talk(cmd, { cwd, ms: 90000, low: true, env }, async say => { got = claude(await say({ subtype: 'get_usage' })) }); return got },      // it goes through its own records first, which can take half a minute
  antigravity: (cmd, cwd) => new Promise(done => execFile(cmd, ['usage', '--json'], { cwd, timeout: 30000 }, (_e, out) => { try { done(agy(JSON.parse(out))) } catch { done(null) } })),
  codex: (cmd, cwd) => new Promise(done => {
    const child = spawn(cmd, ['app-server'], { cwd, stdio: ['pipe', 'pipe', 'ignore'] }), say = o => child.stdin.write(JSON.stringify(o) + '\n')
    let buf = ''
    const end = got => { clearTimeout(timer); try { child.kill() } catch {} done(got) }, timer = setTimeout(() => end(null), 20000)
    child.on('error', () => end(null)); child.on('close', () => end(null)); child.stdin.on('error', () => {})
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', d => {
      buf += d
      for (let i; (i = buf.indexOf('\n')) >= 0;) {
        let o = {}
        try { o = JSON.parse(buf.slice(0, i)) } catch {}
        buf = buf.slice(i + 1)
        if (o.id === 1) { if (!o.result) return end(null); say({ method: 'initialized', params: {} }); say({ method: 'account/rateLimits/read', id: 2 }) }
        if (o.id === 2) return end(codex(o.result))
      }
    })
    say({ method: 'initialize', id: 1, params: { clientInfo: { name: 'agent_hive', title: 'Agent Hive', version: '1' } } })
  }),
}
const ask = (id, cmd, cwd, env) => ASK[id](cmd, cwd, env).catch(() => null)          // env: which Claude account

module.exports = { claude, agy, codex, ask, IDS: Object.keys(ASK) }
