// Which models Claude Code has, as it says itself: their names, how hard each can think, and what it does when nothing was chosen.
// Asked over its control channel, which never calls a model, so it costs nothing
'use strict'
const os = require('os'), { spawn } = require('child_process')

const ARGS = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--settings', '{"disableAllHooks":true}', '--no-session-persistence']
const base = m => String(m).replace(/\[[^\]]*\]$/, '')

// Its answer → {models, names, levels, old, alias, def}. A model goes by its exact id, so a bee stays on it when "opus" comes to mean a newer one
function parse(list) {
  const out = { models: [], names: {}, levels: {}, old: [], alias: {}, def: '' }
  for (const m of Array.isArray(list) ? list : []) {
    const v = String((m && m.value) || '').trim(), runs = String((m && m.resolvedModel) || '').trim()
    if (!v || m.disabled === true) continue
    if (v === 'default') { out.def = runs; continue }
    const tail = (/\[[^\]]*\]$/.exec(v) || [''])[0], id = runs && base(runs) !== base(v) ? base(runs) + ((/\[[^\]]*\]$/.exec(runs) || [''])[0] || tail) : v      // [1m]: the same model with a longer memory
    if (id !== v) out.alias[v] = id
    if (out.models.includes(id)) continue
    out.models.push(id)
    out.names[id] = String(m.displayName || id).replace(/^Claude (?=[A-Z][a-z]+ \d)/, '').slice(0, 60)
    if (m.supportsEffort === true && Array.isArray(m.supportedEffortLevels)) out.levels[id] = m.supportedEffortLevels.filter(l => typeof l === 'string')
    if (m.overflow === true) out.old.push(id)
  }
  return out
}

// A Claude Code that is only asked about itself. work(say) does the asking; an answer is null when this version does not know the question
function talk(cmd, { cwd, ms = 30000, low, env = process.env } = {}, work) {
  return new Promise(resolve => {
    const child = spawn(cmd, ARGS, { cwd, stdio: ['pipe', 'pipe', 'ignore'], env: { ...env, ELECTRON_RUN_AS_NODE: undefined } }), wait = new Map()
    let buf = '', n = 0
    const end = () => { clearTimeout(timer); try { child.kill() } catch {} resolve() }
    const timer = setTimeout(end, ms)
    const say = request => new Promise(r => { const id = 'hive-' + ++n; wait.set(id, r); child.stdin.write(JSON.stringify({ type: 'control_request', request_id: id, request }) + '\n') })
    child.on('error', end); child.on('close', end); child.stdin.on('error', () => {})
    if (low && child.pid) try { os.setPriority(child.pid, 10) } catch {}          // nobody waits for it: everything else goes first
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', d => {
      buf += d
      for (let i; (i = buf.indexOf('\n')) >= 0;) {
        const l = buf.slice(0, i); buf = buf.slice(i + 1)
        if (!l.includes('"control_response"')) continue
        try { const r = JSON.parse(l).response, f = wait.get(r.request_id); if (f) { wait.delete(r.request_id); f(r.subtype === 'success' ? r.response || {} : null) } } catch {}
      }
    })
    Promise.resolve(work(say)).then(end, end)
  })
}

// also: older models somebody is on. Only those: Claude Code takes a second for each one it does not list first
async function ask(cmd, { cwd, also = [], ms } = {}) {
  let got = null
  await talk(cmd, { cwd, ms }, async say => {
    const r = await say({ subtype: 'list_models' }), list = parse(r && r.models)
    if (!list.models.length) return               // an older Claude Code, which does not know the question
    got = { ...list, usual: {}, ultra: {} }
    const look = async id => { const s = await say({ subtype: 'get_settings' }), a = (s && s.applied) || {}; if (a.model === id) { if (a.effort) got.usual[id] = a.effort; if (typeof a.ultracodeAvailable === 'boolean') got.ultra[id] = a.ultracodeAvailable } }
    if (list.def) await look(list.def)
    for (const id of list.models.filter(m => m !== list.def && list.levels[m] && (!list.old.includes(m) || also.includes(m)))) if (await say({ subtype: 'set_model', model: id })) await look(id)
  })
  return got
}

module.exports = { parse, ask, talk }
