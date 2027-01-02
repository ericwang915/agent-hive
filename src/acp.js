// One round on a CLI that speaks the Agent Client Protocol (agentclientprotocol.com): Hermes and OpenClaw. Started as a process of its own, like any other CLI:
//   node acp.js '{"cmd":"hermes","args":["acp"],…}' 'the message'
// It starts the CLI, sends the message, and prints what happens as the same JSON lines Claude Code writes, so the rest of the app needs to know nothing about it.
// cfg: {cmd, args, name, session (to go on with), key (the CLI takes the session as an option: [option, prefix]), model, perm: full | safe | ask, env (for the CLI), hint (said when it does not start)}
'use strict'
const { spawn } = require('child_process'), http = require('http'), crypto = require('crypto')

// What a tool is called in the app, by the kind the CLI gives it
const KIND = { read: 'Read', edit: 'Edit', delete: 'Delete', move: 'Move', search: 'Grep', execute: 'Bash', fetch: 'WebFetch' }
const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {})
function toolOf(u) {
  const raw = obj(u.rawInput), at = ((u.locations || [])[0] || {}).path, title = String(u.title || ''), name = KIND[u.kind] || title.split(/[:(]/)[0].trim().slice(0, 60) || 'tool'
  const diff = (u.content || []).find(c => c && c.type === 'diff')
  if (name === 'Bash') return { name, input: { command: String(raw.command || raw.cmd || title.replace(/^(terminal|exec|bash|shell|run):\s*/i, '')) } }
  if (name === 'Read' || name === 'Edit') return { name, input: { ...raw, file_path: String(raw.file_path || raw.path || at || (diff && diff.path) || title) } }
  return { name, input: Object.keys(raw).length ? raw : { description: title } }
}
function textOf(u) {
  const said = (Array.isArray(u.content) ? u.content : []).map(c => (c && c.type === 'content' && c.content && c.content.type === 'text' ? c.content.text : c && c.type === 'diff' ? `Changed ${c.path}` : '')).filter(Boolean).join('\n')
  return said || (typeof u.rawOutput === 'string' ? u.rawOutput : u.rawOutput ? JSON.stringify(u.rawOutput) : '')
}
// The updates of one round → lines. put: where a line goes
function reader(put) {
  let cur = '', last = '', thinking = false, mind = '', size = 0, used = 0, spoke = false, twice = ''
  const open = new Set(), msg = content => put({ type: 'assistant', message: { role: 'assistant', content } })
  const thought = () => { const t = mind.trim(); mind = ''; if (thinking) msg([{ type: 'thinking', thinking: t }]); thinking = false }
  const flush = () => { twice = ''; thought(); const t = cur.trim(); cur = ''; if (t) { last = t; spoke = true; msg([{ type: 'text', text: t }]) } }
  const done = (id, text) => { if (open.delete(id)) put({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: text }] } }) }
  const add = text => {
    if (!cur) { thought(); put({ type: 'stream_event', event: { type: 'content_block_start', content_block: { type: 'text' } } }) }
    cur += text
    put({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } })
  }
  return {
    update(u) {
      const text = u.content && u.content.type === 'text' ? String(u.content.text || '') : ''
      if (u.sessionUpdate === 'agent_message_chunk') {
        if (!text) return
        if (twice) { const t = twice; twice = ''; add(t) }          // more came after it, so it was no repeat
        // Hermes says the whole answer once more at the end
        if (text.trim().length > 1 && text.trim() === (cur.trim() || last)) { twice = text; return }
        add(text)
      } else if (u.sessionUpdate === 'agent_thought_chunk') {
        if (!thinking && !cur) { thinking = true; put({ type: 'stream_event', event: { type: 'content_block_start', content_block: { type: 'thinking' } } }) }
        if (thinking) mind += text
      } else if (u.sessionUpdate === 'tool_call') {
        flush(); last = ''
        const t = toolOf(u); open.add(u.toolCallId)
        msg([{ type: 'tool_use', id: u.toolCallId, name: t.name, input: t.input }])
        if (u.status === 'completed' || u.status === 'failed') done(u.toolCallId, textOf(u))
      } else if (u.sessionUpdate === 'tool_call_update') {
        if (u.status === 'completed' || u.status === 'failed') done(u.toolCallId, textOf(u) || (u.status === 'failed' ? 'It failed' : ''))
      } else if (u.sessionUpdate === 'usage_update') { size = +u.size || size; used = +u.used || used }
    },
    // r: what session/prompt answered
    end(r, sid) {
      flush(); for (const id of [...open]) done(id, '')
      const u = obj(r.usage), n = k => Math.max(0, +u[k] || 0)
      if (used) put({ type: 'assistant', message: { role: 'assistant', content: [], usage: { input_tokens: used } } })
      const bad = { refusal: 'It did not take the message', max_tokens: 'The answer reached the length its model allows, and may be cut short', max_turn_requests: 'It stopped: this round took too many steps' }[r.stopReason]
      put({ type: 'result', is_error: !!bad, result: bad || last, session_id: sid, usage: { input_tokens: n('inputTokens') || Math.max(0, n('totalTokens') - n('outputTokens')), output_tokens: n('outputTokens') }, ...(size ? { modelUsage: { it: { contextWindow: size } } } : {}) })
      return !bad
    },
    spoke: () => spoke || !!cur.trim(),
  }
}

// The user's OK, asked through the app. The CLI waits for a minute and then goes on without; the card goes away with the request
function askUser(env, tool, input) {
  return new Promise(resolve => {
    const data = JSON.stringify({ agent: env.HIVE_AGENT, tool, input })
    const req = http.request({ host: '127.0.0.1', port: env.HIVE_PORT, path: '/approve', method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data), 'x-hive-token': env.HIVE_TOKEN || '' } }, res => {
      let out = ''
      res.setEncoding('utf8'); res.on('data', d => (out += d)); res.on('end', () => { try { resolve(JSON.parse(out).behavior === 'allow') } catch { resolve(false) } })
    })
    req.on('error', () => resolve(false)); req.setTimeout(57000, () => { req.destroy(); resolve(false) })
    req.end(data)
  })
}

function main(cfg, prompt) {
  const env = { ...process.env }, hive = { HIVE_PORT: env.HIVE_PORT, HIVE_TOKEN: env.HIVE_TOKEN, HIVE_AGENT: env.HIVE_AGENT }
  for (const k of ['ELECTRON_RUN_AS_NODE', ...Object.keys(hive)]) delete env[k]
  Object.assign(env, cfg.env)
  const put = o => process.stdout.write(JSON.stringify(o) + '\n')
  let sid = cfg.session || ''
  if (cfg.key && !sid) sid = cfg.key[1] + crypto.randomUUID()
  const child = spawn(cfg.cmd, [...cfg.args, ...(cfg.key ? [cfg.key[0], sid] : [])], { stdio: ['pipe', 'pipe', 'pipe'], env }), wait = new Map(), read = reader(put)
  let n = 0, buf = '', err = '', on = '', live = false, over = false
  const out = o => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n')
  const call = (method, params) => new Promise((ok, no) => { const id = ++n; wait.set(id, { ok, no }); out({ id, method, params }) })
  // the whole family goes: what the CLI itself started may still be at work
  const bye = code => process.stdout.write('', () => process.exit(code))          // not before the app has read everything: a long answer may still be in the pipe
  const quit = code => { if (over) return; over = true; process.exitCode = code; try { child.kill('SIGTERM') } catch {} setTimeout(() => { try { child.kill('SIGKILL') } catch {} bye(code) }, 1500); child.once('close', () => bye(code)) }
  // the app is gone: the CLI goes too. It is noticed by what cannot be written any more, and by the parent when nothing is being said
  process.stdout.on('error', () => quit(143))
  const app = process.ppid
  setInterval(() => { if (process.ppid !== app) quit(143) }, 2000).unref()
  const fail = text => { if (over) return; put({ type: 'result', is_error: true, result: text, ...(sid && { session_id: sid }) }); quit(1) }
  const why = () => err.replace(/\x1b\[[\d;]*m/g, '').split('\n').map(l => l.trim()).filter(Boolean).filter(l => /error|fail|refused|not |cannot|missing|invalid/i.test(l)).pop() || ''

  async function asked(p) {
    const options = p.options || [], pick = (...kinds) => options.find(o => kinds.includes(o.kind)), t = toolOf({ ...p.toolCall, kind: (p.toolCall || {}).kind || 'execute' })
    const yes = cfg.perm === 'full' || (cfg.perm === 'ask' && hive.HIVE_PORT && await askUser(hive, t.name, t.input)), o = yes ? pick('allow_once', 'allow_always') : pick('reject_once', 'reject_always')
    return { outcome: o ? { outcome: 'selected', optionId: o.optionId } : { outcome: 'cancelled' } }
  }
  async function line(l) {
    let m = null
    try { m = JSON.parse(l) } catch { return }
    if (m.method === undefined) { const w = wait.get(m.id); wait.delete(m.id); if (w) m.error ? w.no(Object.assign(new Error([m.error.message, typeof obj(m.error.data).details === 'string' && m.error.data.details].filter(Boolean).join(': ')), { code: m.error.code })) : w.ok(m.result); return }
    if (m.method === 'session/update') { if (live) read.update(obj((m.params || {}).update)); return }          // not live: an old conversation being read out again
    if (m.id === undefined) return
    if (m.method === 'session/request_permission') return out({ id: m.id, result: await asked(m.params || {}) })
    out({ id: m.id, error: { code: -32601, message: 'Method not found' } })
  }
  child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8')
  child.stdout.on('data', d => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0;) { const l = buf.slice(0, i); buf = buf.slice(i + 1); line(l) } })
  child.stderr.on('data', d => { err = (err + d).slice(-8000) })
  child.stdin.on('error', () => {})
  child.on('error', e => fail(`${cfg.name} did not start: ${e.message}`))
  child.on('close', code => fail([`${cfg.name} ended before it answered${code ? ` (exit code ${code})` : ''}`, why(), cfg.hint].filter(Boolean).join('. ')))
  // Stopped from the app: the CLI hears of it first, so that it keeps what was said and its own workers stop too
  const stop = () => { if (!on || over) return quit(143); out({ method: 'session/cancel', params: { sessionId: on } }); setTimeout(() => quit(143), 2500) }
  process.on('SIGTERM', stop); process.on('SIGINT', stop)

  const gone = () => Object.assign(new Error('No conversation found with session ID: ' + sid), { gone: true })          // the app starts a new one
  ;(async () => {
    const hello = await call('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: { name: 'agent-hive', title: 'Agent Hive', version: '1' } })
    const at = { cwd: process.cwd(), mcpServers: [] }, can = obj(hello.agentCapabilities)
    let s
    if (cfg.session && !cfg.key) {
      s = can.loadSession === false ? null : await call('session/load', { ...at, sessionId: sid }).catch(() => null)
      if (!s) throw gone()
      on = sid
    } else { s = obj(await call('session/new', at)); on = s.sessionId; if (!cfg.key) sid = on }
    const models = (obj(s.models).availableModels || []).map(x => ({ id: String(x.modelId), name: String(x.name || x.modelId) }))
    put({ type: 'system', subtype: 'init', session_id: sid, ...(models.length ? { hive_models: models } : {}) })
    if (cfg.model && cfg.model !== obj(s.models).currentModelId) await call('session/set_model', { sessionId: on, modelId: cfg.model })
    live = true
    const r = obj(await call('session/prompt', { sessionId: on, prompt: [{ type: 'text', text: prompt }] }))
    if (r.stopReason === 'refusal' && cfg.session && !cfg.key && !read.spoke()) throw gone()          // Hermes only says so now
    if (r.stopReason === 'cancelled') { read.end(r, sid); return quit(143) }
    if (!read.spoke() && r.stopReason === 'end_turn') return fail([`${cfg.name} gave no answer`, why()].filter(Boolean).join('. '))
    quit(read.end(r, sid) ? 0 : 1)
  })().catch(e => fail(e.gone ? e.message : [e.message || 'It did not work', /gateway|connect|refused|closed/i.test(e.message) && cfg.hint].filter(Boolean).join('. ')))
}

module.exports = { toolOf, textOf, reader }
if (require.main === module) main(JSON.parse(process.argv[2]), process.argv[3] || '')
