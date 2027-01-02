// What goes on around the chats, in the main process: the tools a bee has for the app itself, automations, usage limits, looking around, going back
// in a conversation, workspaces and pull requests. main.js hands in what it owns (h) and calls the hooks at the bottom
'use strict'
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const bt = require('./beetools'), gits = require('./git'), core = require('./core'), garden = require('./garden'), layers = require('./layers'), evs = require('./events')
const { titleFrom, chatAt } = require('./common')
const { git, tryGit, repoInfo, headOf, lastDue } = core

module.exports = h => {
  const S = () => h.state, uid = (n = 5) => crypto.randomBytes(n).toString('hex')
  const cut = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n)
  const beeNamed = name => { const n = cut(name, 60).replace(/^@/, '').toLowerCase(), b = S().agents.find(a => a.name.toLowerCase() === n) || (S().keeper && S().keeper.name.toLowerCase() === n ? S().keeper : null); if (!b) throw new Error(`There is no bee called "${cut(name, 40)}". The bees here: ${S().agents.map(a => a.name).join(', ')}`); return b }
  const lastLine = t => cut(String(t || '').replace(/[*`#]/g, ''), 200)

  // ───────── Memory, written while the bee works ─────────
  function remember(a, args) {
    const text = cut(args.text, 400), bee = h.beeFor(a), about = args.about === 'user' || bee.plain ? 'hive' : 'me', key = about === 'hive' ? 'hive' : bee.id
    if (text.length < 4) throw new Error('Give the fact as one sentence')
    if (bt.secretish(text)) throw new Error('That looks like a key or a password. Memory is plain text that every session reads, so it is not stored there')
    const root = h.wsRoot(), l = h.layerOf(root, key), got = layers.note(l, { text, bee: bee.id, name: bee.name, sec: key === 'hive' ? layers.SECS[0] : '' }, h.today())
    if (got.op === 'wrong') throw new Error('The user took this line out of the memory before. Do not save it again unless they say so')
    h.layerWrite(root, key, l, bee.name); h.send('garden-changed')
    if (got.op === 'add') h.log(a, { role: 'memory', op: 'add', key, oid: got.id, text })
    return { text: got.op === 'add' ? 'Saved. Your later sessions start with it.' : 'This is in your memory already.' }
  }
  function forget(a, args) {
    const bee = h.beeFor(a), root = h.wsRoot(), text = cut(args.text, 400)
    for (const key of [bee.id, 'hive']) {
      const l = h.layerOf(root, key), o = layers.find(l, text)
      if (!o) continue
      if (o.state === 'user') throw new Error('The user wrote that line themselves. Tell them it looks wrong; they can change it under Memory')
      layers.drop(l, o.id, h.today(), `Taken out by ${bee.name}`)
      h.layerWrite(root, key, l, bee.name); h.send('garden-changed')
      h.log(a, { role: 'memory', op: 'drop', key, oid: o.id, text: o.text })
      return { text: 'Taken out of the memory.' }
    }
    throw new Error('No line like that is in your memory')
  }
  // The user takes back what a bee did to its memory
  function memUndo(a, key, oid, op) {
    if (key !== 'hive' && !h.byId(key)) throw new Error('This bee no longer exists')
    const root = h.wsRoot(), l = layers.load(root, key)
    if (!l || !(op === 'drop' ? layers.restore(l, oid) : op === 'again' ? layers.drop(l, oid, h.today(), 'Taken back by you') : op === 'wrong' ? layers.reject(l, oid, h.today()) : layers.erase(l, oid))) throw new Error('That line is no longer there')
    h.layerWrite(root, key, l, 'user'); h.send('garden-changed')
    h.log(a, { role: 'memory', op: 'undo', key, oid })
  }

  // ───────── Tasks ─────────
  const ST = ['todo', 'doing', 'done']
  const tasksPush = () => { h.save(); h.send('tasks', S().tasks) }
  function taskAdd(o) {
    const text = cut(o.text, 300)
    if (!text) throw new Error('Say what is to be done')
    if (o.bee && !h.byId(o.bee)) throw new Error('This bee no longer exists')
    const mine = S().tasks.filter(t => t.bee === (o.bee || ''))
    if (mine.length >= 200) { const old = mine.find(t => t.status === 'done'); if (!old) throw new Error('The task list is full'); S().tasks = S().tasks.filter(t => t !== old) }
    const t = { id: 't' + uid(4), bee: o.bee || '', text, note: String(o.note || '').trim().slice(0, 4000), status: ST.includes(o.status) ? o.status : 'todo', by: o.by || 'you', t: Date.now(), ...(o.chat ? { chat: o.chat } : {}) }
    S().tasks.push(t); tasksPush()
    return t
  }
  function taskSet(id, o) {
    const t = S().tasks.find(x => x.id === id)
    if (!t) throw new Error('That task is no longer there')
    if (typeof o.text === 'string' && cut(o.text, 300)) t.text = cut(o.text, 300)
    if (typeof o.note === 'string') t.note = o.note.trim().slice(0, 4000)
    if (typeof o.bee === 'string' && (!o.bee || h.byId(o.bee))) t.bee = o.bee
    if (ST.includes(o.status) && o.status !== t.status) { t.status = o.status; if (o.status === 'done') t.doneAt = Date.now(); else delete t.doneAt }
    tasksPush()
    return t
  }
  const taskDrop = id => { S().tasks = S().tasks.filter(t => t.id !== id); tasksPush() }
  function taskStart(id) {                                // the user hands a task to its bee: a chat of its own
    const t = S().tasks.find(x => x.id === id), b = t && h.byId(t.bee)
    if (!t) throw new Error('That task is no longer there')
    if (!b) throw new Error('Pick a bee for this task first')
    const c = h.newChat(b, { title: titleFrom(t.text) })
    t.chat = c.id; taskSet(t.id, { status: 'doing' })
    h.run(c, `${t.text}${t.note ? '\n\n' + t.note : ''}${b.engine === 'claude' ? `\n\n<hive-context>This is the task ${t.id} on your task list. Mark it done there when it is finished.</hive-context>` : ''}`, 'chat', { show: t.text + (t.note ? '\n\n' + t.note : '') })
    return { id: c.id }
  }
  function taskTool(a, args) {
    const bee = h.beeFor(a), mine = () => S().tasks.filter(t => t.bee === bee.id), line = t => `${t.id} [${t.status}] ${t.text}`
    const own = id => { const t = mine().find(x => x.id === String(id || '')); if (!t) throw new Error('No task with that id on your list. Use op "list"'); return t }
    if (args.op === 'add') return { text: `Added: ${line(taskAdd({ bee: bee.id, text: args.text, note: args.note, status: args.status, by: 'bee', chat: a.id }))}` }
    if (args.op === 'update') return { text: `Now: ${line(taskSet(own(args.id).id, { text: args.text, note: args.note, status: args.status }))}` }
    if (args.op === 'remove') { taskDrop(own(args.id).id); return { text: 'Removed.' } }
    const list = mine().filter(t => t.status !== 'done' || Date.now() - (t.doneAt || 0) < 7 * 86400000)
    return { text: list.map(t => line(t) + (t.note ? `\n  ${cut(t.note, 300)}` : '')).join('\n') || 'Your task list is empty.' }
  }

  // ───────── Automations ─────────
  const RUNS = 20
  const autosPush = () => { h.save(); h.send('autos', S().autos) }
  const autoById = id => { const x = S().autos.find(k => k.id === id); if (!x) throw new Error('This automation no longer exists'); return x }
  const startKey = x => { delete x.evt; x.lastSchedKey = x.schedule.mode === 'adhoc' ? '' : (lastDue(x.schedule) || {}).key || '' }      // the first run is the next time, not the one that has passed today
  function autoFields(c, bee) {
    const label = cut(c.label || c.name, 60), prompt = String(c.prompt || '').trim().slice(0, 40000)
    if (!prompt) throw new Error('Say what the bee should do each time')
    const schedule = h.parseSchedule(c.schedule, prompt, bee.id)
    if (schedule.mode === 'manual') throw new Error('Pick when it runs')
    return { label: label || titleFrom(prompt), prompt, schedule, where: c.where === 'home' ? 'home' : 'new' }
  }
  // The model its runs are on, of the CLI the bee has now. Nothing chosen: as the bee
  function withOf(c, bee) {
    const model = String(c.model || '').trim(), effort = String(c.effort || ''), e = core.ENGINES[bee.engine] || {}
    if (!core.validModel(model) || model.length > 80) throw new Error('Invalid model name')
    return { engine: bee.engine, model, effort: (e.efforts || []).includes(effort) ? effort : '' }
  }
  function autoSave(c, by) {
    const old = c.id ? autoById(c.id) : null, bee = h.byId(old ? old.bee : c.bee)
    if (!bee) throw new Error('Pick the bee that does this')
    if (!old && S().autos.filter(x => x.bee === bee.id).length >= 30) throw new Error(`${bee.name} has 30 automations already`)
    const f = autoFields(c, bee), same = old && JSON.stringify(old.schedule) === JSON.stringify(f.schedule)
    // a check is a shell command, so only the user can set one: by is set when a bee writes the automation
    const more = by ? {} : { precheck: String(c.precheck || '').trim().slice(0, 1000), grace: Math.max(0, Math.min(10080, Math.round(+c.grace >= 0 ? +c.grace : 720))), ...withOf(c, bee) }
    const x = old || h.asChat(bee, { id: 'a' + uid(), bee: bee.id, on: true, runs: [], precheck: '', grace: 720, by: by || '', createdAt: Date.now() })
    const fired = old && !same && old.schedule.mode === 'adhoc' && new Date(old.schedule.at) <= new Date()      // it ran once and switched itself off: a new time switches it on again
    Object.assign(x, f, more, fired ? { on: true } : {}, typeof c.on === 'boolean' ? { on: c.on } : {})
    if (!by) delete x.permission
    if (!same) startKey(x)
    if (!old) S().autos.push(x)
    autosPush()
    return x
  }
  function autoSet(id, op) {
    const x = autoById(id)
    if (op === 'on' || op === 'off') { x.on = op === 'on'; if (x.on) startKey(x) }
    else if (op === 'remove') { S().autos = S().autos.filter(k => k !== x); for (const c of S().chats.filter(k => k.auto === x.id)) h.chatDelete(c) }
    else if (op === 'run') { autosPush(); return void autoRun(x, { by: 'you' }) }
    autosPush()
  }
  function autoTool(a, args) {
    const bee = h.beeFor(a), mine = S().autos.filter(x => x.bee === bee.id), show = x => `${x.id} "${x.label}" ${JSON.stringify(x.schedule)}${x.on ? '' : ' (paused)'}: ${cut(x.prompt, 200)}`
    const own = () => { const x = mine.find(k => k.id === String(args.id || '')); if (!x) throw new Error('No automation of yours has that id. Use op "list"'); return x }
    if (args.op !== 'list' && a.depth) throw new Error('This work came from another bee, so it cannot change automations here. Say in your reply what should run and when')
    if (args.op === 'create' || args.op === 'update') {
      const old = args.op === 'update' ? own() : null, cap = rights(a, bee)
      const x = autoSave({ id: old && old.id, bee: bee.id, label: args.name || (old && old.label), prompt: args.prompt || (old && old.prompt), schedule: args.when ? bt.parseWhen(args.when) : old && old.schedule, where: old ? old.where : 'new', on: typeof args.on === 'boolean' ? args.on : undefined }, bee.name)
      // made in a chat that may do less than the bee: the runs may do no more than that chat, until the user saves the automation themselves
      if (cap !== bee.permission) { x.permission = cap; x.where = 'new'; autosPush() }
      h.log(a, { role: 'system', text: `${old ? 'Changed' : 'Created'} the automation "${x.label}"` })
      h.event(a, `${old ? 'Changed' : 'Created'} the automation "${x.label}"`, 'auto')
      return { text: `${old ? 'Changed' : 'Created'}: ${show(x)}` }
    }
    if (args.op === 'remove') { const x = own(); autoSet(x.id, 'remove'); h.log(a, { role: 'system', text: `Removed the automation "${x.label}"` }); return { text: 'Removed.' } }
    return { text: mine.map(show).join('\n') || 'You have no automations.' }
  }
  const note = (x, r) => { x.runs = [r, ...(x.runs || [])].slice(0, RUNS); autosPush(); return r }
  // A run is still going on: at work, waiting its turn or to be tried again, asleep with the Mac, or waiting for a usage limit to end (not one that waits for the user after that)
  const going = id => { const c = h.anyId(id); return !!c && (h.busy(id) || h.waits(id) || !!(c.queue || []).length || c.status === 'sleeping' || !!(c.limit && c.limit.until && (c.limit.auto || c.limit.until > Date.now()))) }
  const checking = new Set()                              // automations whose check is running
  const autoGoing = x => checking.has(x.id) || (x.runs || []).some(r => r.st === 'running' && going(r.chat))
  // One run. o: by ('you' when started by hand), title and lines (what happened, for an event), depth
  async function autoRun(x, o = {}) {
    const bee = h.byId(x.bee)
    if (!bee) return
    if (o.late) return void note(x, { t: Date.now(), st: 'missed', text: `Due ${o.late} earlier, more than it may be late` })
    if (autoGoing(x)) return void (o.by ? h.say('It is still running') : note(x, { t: Date.now(), st: 'skipped', text: 'The run before was still going' }))
    if (x.precheck && !o.by) {
      const on = x.on
      checking.add(x.id)
      let r
      try { r = await h.shell(x.precheck, h.dirOf(bee), 60000) } finally { checking.delete(x.id) }
      if (!S().autos.includes(x) || (on && !x.on) || autoGoing(x)) return      // removed, paused or started by hand meanwhile
      if (r.code !== 0) return void note(x, { t: Date.now(), st: 'skipped', text: `The check said no${r.out ? ': ' + cut(r.out, 160) : ''}` })
    }
    const rec = note(x, { t: Date.now(), st: 'running', by: o.by || '', id: uid(3) })
    const prompt = bt.autoPrompt(x, o.by ? 'started by the user' : '') + (o.title ? `\n\n--- What happened ---\n${o.title}${o.lines && o.lines.length ? '\n' + o.lines.join('\n') : ''}` : '')
    const meta = { show: x.prompt, auto: x.id, autoRun: rec.id, evDepth: o.depth || 0 }
    let c = bee
    if (x.where !== 'home') {
      c = h.newChat(bee, { kind: 'auto', auto: x.id, title: x.label, ...(Object.hasOwn(x, 'permission') ? { permission: rights(x, bee) } : {}) })
      if (x.engine === bee.engine && (x.model || x.effort)) try { h.setModel(c, { model: x.model || bee.model, effort: x.effort || (x.model ? '' : bee.effort), ultra: !x.model && !x.effort && bee.ultra }) } catch {}
      const old = S().chats.filter(k => k.auto === x.id && k !== c).sort((p, q) => chatAt(q) - chatAt(p)).slice(RUNS - 1)
      for (const k of old) if (h.spare(k) && (k.ctx || {}).why !== 'chat') h.chatDelete(k)      // one the user went on talking in stays
    }
    rec.chat = c.id; autosPush()
    h.run(c, prompt, o.title ? 'event' : 'schedule', meta)
    if (!going(c.id)) { rec.st = 'error'; rec.text = c.status === 'error' ? 'It could not start' : 'It did not start (the budget for today is used up)'; autosPush() }
  }
  function autoTick(now = new Date()) {
    let caught = 0                                        // after a night with the lid closed: two at a time, not all at once
    for (const x of S().autos) for (const r of x.runs || []) if (r.st === 'running' && !going(r.chat)) { r.st = 'stopped'; autosPush() }      // it ended without a round that says so
    for (const x of [...S().autos]) {
      if (!x.on || !h.byId(x.bee)) continue
      const due = lastDue(x.schedule, now), key = due && due.key
      if (!key || key === x.lastSchedKey || (/^\d/.test(key) && key < x.lastSchedKey)) continue      // earlier than the last one: the clock was set back, or the Mac flew west
      const late = Math.round((now - due.at) / 60000)
      if (late > 5 && !(x.grace > 0 && late > x.grace) && ++caught > 2) continue      // on the next tick
      x.lastSchedKey = key
      if (x.schedule.mode === 'adhoc') x.on = false
      autoRun(x, x.grace > 0 && late > x.grace ? { late: late >= 120 ? `${Math.round(late / 60)} hours` : `${late} minutes` } : {})
    }
  }

  // ───────── Questions to the user ─────────
  const waiting = new Map()                               // question id → resolve(answer), for a bee that waits
  function ask(a, args, waits) {
    const question = String(args.question || '').trim().slice(0, 2000), options = [...new Set((Array.isArray(args.options) ? args.options : []).map(o => cut(o, 200)).filter(Boolean))].slice(0, 6)
    if (!question) throw new Error('The question is empty')
    const q = { id: 'q' + uid(), t: Date.now(), question, options, many: !!args.many, ...(waits ? {} : { later: true }) }
    a.asks = [...(a.asks || []), q]
    h.log(a, { role: 'ask', id: q.id, text: question, options })
    h.event(a, cut(question, 200), 'ask', true)
    return waits ? new Promise(resolve => waiting.set(q.id, resolve)) : q
  }
  const dropAsk = (a, id) => { a.asks = (a.asks || []).filter(q => q.id !== id) }
  function answer(a, id, text) {
    const q = (a.asks || []).find(x => x.id === id), f = waiting.get(id)
    text = String(text || '').trim().slice(0, 20000)
    if (!q) throw new Error('This question is no longer open')
    if (!text) throw new Error('The answer is empty')
    dropAsk(a, id); waiting.delete(id)
    if (f) { h.log(a, { role: 'answer', id, text }); f(text) }
    else if (!h.roomAnswer || !h.roomAnswer(a, q, text)) h.actions.run(a, q.question.length < 200 ? `About "${q.question}": ${text}` : text)
    h.push()
  }
  // a round is over: whoever still waited is told so. A question that is answered with the next message stays
  function closeAsks(a) {
    for (const q of a.asks || []) { const f = waiting.get(q.id); if (f) { waiting.delete(q.id); f('') } }
    a.asks = (a.asks || []).filter(q => q.later)
  }

  // ───────── Asking and handing work to another bee ─────────
  const DEEP = 2, ORDER = ['plan', 'ask', 'safe', 'auto', 'full']
  // the work of one bee never runs with more rights than the bee it came from has
  const rights = (a, b) => ORDER[Math.min(ORDER.indexOf(a.permission), ORDER.indexOf(b.permission))] || 'safe'
  const answers = new Map()                               // chat id → resolve({ok, text})
  function guest(a, name, kind, title) {
    const b = beeNamed(name), me = h.beeFor(a)
    if (b === me) throw new Error('That is you')
    if ((a.depth || 0) >= DEEP) throw new Error('This question already came from another bee. Answer it yourself')
    if (b.status === 'setup') throw new Error(`${b.name} is still setting up its repo`)
    if (h.overBudget()) throw new Error('Today\'s budget is used up')
    return h.newChat(b, { kind, title: titleFrom(title), depth: (a.depth || 0) + 1, from: a.id, permission: rights(a, b) })
  }
  async function askBee(a, args, onClose) {
    const q = String(args.question || '').trim().slice(0, 20000)
    if (!q) throw new Error('The question is empty')
    const c = guest(a, args.bee, 'ask', q)
    h.log(a, { role: 'system', text: `Asked ${c.name}: ${cut(q, 160)}`, to: c.id })
    const got = new Promise(resolve => answers.set(c.id, resolve))
    onClose(() => { if (answers.delete(c.id)) h.actions.stop(c) })
    h.run(c, `${q}\n\n<hive-context>${h.beeFor(a).plain ? `A chat in the project ${h.beeFor(a).name}` : `${h.beeFor(a).name}, another bee,`} asks you this and waits for the answer. Answer it from what you know and can look up in your project. Do not change anything, and do not start other work.</hive-context>`, 'bee', { from: h.beeFor(a).name, show: q, evDepth: (a.ctx || {}).evDepth })
    if (!h.busy(c.id) && !(c.queue || []).length && answers.delete(c.id)) throw new Error(`${c.name} could not start`)
    const r = await got
    if (!r.ok) throw new Error(`${c.name} gave no answer: ${r.text || 'it was stopped'}`)
    return { text: `${c.name} answered:\n\n${r.text.slice(-12000)}` }
  }
  function handOff(a, args) {
    const task = String(args.task || '').trim().slice(0, 20000)
    if (!task) throw new Error('Say what is to be done')
    const c = guest(a, args.bee, 'job', task)
    if (args.report) c.back = true
    c.told = true                                          // when it cannot even start, that is said right here
    h.log(a, { role: 'system', text: `Handed to ${c.name}: ${cut(task, 160)}`, to: c.id })
    h.run(c, task, 'bee', { from: h.beeFor(a).name, evDepth: (a.ctx || {}).evDepth })
    if (!h.busy(c.id) && !(c.queue || []).length) throw new Error(`${c.name} could not start: ${(h.readLog(c.id).filter(e => e.role === 'error').pop() || {}).text || 'see its chat'}`)
    delete c.told
    return { text: `${c.name} has it and works on it in a chat of its own. ${args.report ? 'Its result comes to you as a message; do not wait for it.' : 'You will not hear back.'}` }
  }
  function chatsTool(a, args) {
    if (a.from && h.beeFor(a).keeper) throw new Error('Another bee asked you this, so what the user said in your other chats is not looked up')
    const b = h.beeFor(a), list = [...(b.plain ? [] : [b]), ...h.chatsOf(b)].filter(c => c !== a && c.kind !== 'look')
    if (!args.id) return { text: list.sort((x, y) => chatAt(y) - chatAt(x)).slice(0, 30).map(c => `${c.id} "${c.bee ? c.title || 'Chat' : 'Home Chat'}"${chatAt(c) ? ', last active ' + new Date(chatAt(c)).toISOString().slice(0, 16).replace('T', ' ') : ''}`).join('\n') || 'No other chats.' }
    const c = list.find(x => x.id === String(args.id))
    if (!c) throw new Error('No chat of yours has that id. Call this without an id for the list')
    return { text: h.readLog(c.id).filter(e => (e.role === 'user' || e.role === 'assistant') && !e.sub).slice(-12).map(e => `${e.role === 'user' ? 'User' : 'You'}: ${String(e.text).slice(0, 2500)}`).join('\n\n').slice(-14000) || '(nothing said yet)' }
  }

  // What a bee calls through its tools. onClose: runs when the bee's round ends first
  async function tool(a, name, args, onClose) {
    if (h.beeFor(a).plain && bt.BEE_ONLY.includes(name)) throw new Error('No such tool: ' + name)
    const plan = a.permission === 'plan', no = what => { throw new Error(`Not while planning: ${what}`) }
    switch (name) {
      case 'remember': return remember(a, args)
      case 'forget': return forget(a, args)
      case 'task': return taskTool(a, args)
      case 'automation': return plan && args.op !== 'list' ? no('the user has to allow changes first') : autoTool(a, args)
      case 'chats': return chatsTool(a, args)
      case 'ask_bee': return askBee(a, args, onClose)
      case 'wiki': return h.wikiTool(a, args, onClose)
      case 'memory': case 'skills': return h.courtTool(a, name, args, onClose)
      case 'hand_off': return plan ? no('the user has to allow changes first') : handOff(a, args)
      case 'ask_user': {
        const got = ask(a, args, true), id = a.asks[a.asks.length - 1].id
        onClose(() => { if (waiting.delete(id)) { dropAsk(a, id); h.push() } })
        const text = await got
        return { text: text ? `The user answered: ${text}` : 'No answer: the round ended' }
      }
    }
    throw new Error('No such tool: ' + name)
  }
  // The same from a CLI that writes them at the end of its reply
  function acts(a, list) {
    for (const x of list) if (!h.beeFor(a).plain || !bt.BEE_ONLY.includes(x.tool)) try {
      if (x.tool === 'ask_user') ask(a, x.args, false)
      else if (x.tool === 'task') taskTool(a, x.args)
      else if (x.tool === 'wiki') h.wikiAct(a, x.args)
      else if (['memory', 'skills'].includes(x.tool)) h.courtAct(a, x.tool, x.args)
      else if (['remember', 'forget', 'automation', 'hand_off'].includes(x.tool) && !(a.permission === 'plan' && x.tool !== 'remember' && x.tool !== 'forget')) ({ remember, forget, automation: autoTool, hand_off: handOff })[x.tool](a, x.args)
    } catch (e) { h.log(a, { role: 'system', text: `Agent Hive: ${e.message}` }) }
  }

  // ───────── Usage limits ─────────
  const TRIES = 5, LATER = 15000
  // Called when a round failed. until: from the CLI's own event, when it sent one. → the text of the line shown, or '' when this is not about a limit
  function limitHit(a, text, until, again, sure) {
    const said = bt.limitOf(text), at = until || (sure ? said || 0 : said)
    if (at === null) return ''
    const n = ((a.limit && a.limit.n) || 0) + 1, when = at > Date.now() ? at : Date.now() + 30 * 60000
    a.limit = { until: when, guess: !at, n, auto: n <= TRIES && S().settings.limitGo !== false, ...(again ? { again } : {}) }
    h.log(a, { role: 'limit', text: lastLine(text), until: when, guess: !at })
    if (a.kind !== 'look') h.event(a, `Reached its usage limit${a.limit.auto ? '; goes on when it is over' : ''}`, 'limit', true)
    return 'limit'
  }
  function limitGo(a) {
    const l = a.limit
    if (!l || h.busy(a.id)) return
    a.limit = { n: l.n }                                   // counts the tries in a row until a round goes well
    if (l.again) h.run(a, l.again.prompt, l.again.why, { ...l.again.meta, shown: true, goOn: true })
    else h.run(a, 'The usage limit is over. Continue the unfinished task.', 'resume')
    h.drainFolder(a); h.push()
  }
  function limitSet(a, op) {
    if (!a.limit || !a.limit.until) return
    if (op === 'now') return limitGo(a)
    if (op === 'off') a.limit.auto = false
    if (op === 'on') a.limit.auto = true
    if (op === 'drop') { delete a.limit; a.status = 'idle'; h.log(a, { role: 'system', text: 'Not continued' }); h.settleOwed(a, ''); over(a, 'It reached its usage limit'); h.drainFolder(a) }
    h.push()
  }
  const limitTick = now => { for (const a of h.runners()) if (a.limit && a.limit.until && a.limit.auto && now >= a.limit.until + LATER) limitGo(a) }

  // ───────── Look around ─────────
  const ideasPush = () => { h.save(); h.send('ideas', S().ideas) }
  function look(b, by) {
    if (h.chatsOf(b).some(c => c.kind === 'look' && h.busy(c.id))) throw new Error('It is looking around already')
    if (b.status === 'setup') throw new Error('It is still setting up its repo')
    if (!core.READS.includes(b.engine)) throw new Error(`${(core.ENGINES[b.engine] || {}).label || 'Its engine'} cannot be told to only read, so this bee does not look around`)
    b.look = { ...(b.look || {}), lastAt: Date.now() }
    const c = h.newChat(b, { kind: 'look', title: 'Look around', permission: 'plan' })
    const open = S().tasks.filter(t => t.bee === b.id && t.status !== 'done').map(t => '- ' + t.text).join('\n'), seen = S().ideas.filter(x => x.bee === b.id).slice(0, 30).map(x => '- ' + x.title).join('\n')
    h.run(c, bt.lookPrompt(open, seen), by === 'you' ? 'chat' : 'schedule', { show: 'Look around', silent: true })
    if (!h.busy(c.id)) { h.chatDelete(c); if (by === 'you') throw new Error('It could not start') }
  }
  function lookDone(c, reply, ok) {
    const b = h.byId(c.bee), got = ok ? bt.parseIdeas(reply) : null
    if (!got) { if (ok) h.event(b, 'Looked around, but its list could not be read', 'warn'); return h.chatDelete(c) }      // the ideas from before stay
    S().ideas = [...got.map(x => ({ id: 'i' + uid(4), bee: b.id, t: Date.now(), ...x })), ...S().ideas.filter(x => x.bee !== b.id || x.off)].slice(0, 200)
    if (got.length || (c.ctx || {}).why === 'chat') h.event(b, `Looked around: ${got.length || 'no'} idea${got.length === 1 ? '' : 's'}`, 'idea')
    ideasPush(); h.chatDelete(c)
  }
  function ideaDo(id, op) {
    const x = S().ideas.find(k => k.id === id), b = x && h.byId(x.bee)
    if (!x || !b) throw new Error('That idea is no longer there')
    x.off = Date.now(); ideasPush()                        // kept for a while, so it is not suggested again
    if (op === 'task') return void taskAdd({ bee: b.id, text: x.title, note: x.prompt })
    if (op !== 'start') return
    const c = h.newChat(b, { title: x.title })
    h.run(c, x.prompt, 'chat')
    return { id: c.id }
  }
  function lookTick(now) {
    if (h.overBudget()) return
    for (const b of S().agents) {
      const l = b.look
      if (!l || !l.on || now - (l.lastAt || 0) < l.every * 3600000 || h.busy(b.id) || ['paused', 'stopped', 'setup'].includes(b.status) || !core.READS.includes(b.engine)) continue
      if (Math.max(...[b, ...h.chatsOf(b)].map(c => (c.kind === 'look' ? 0 : c.lastEndAt || 0))) < (l.lastAt || 0) && now - (l.lastAt || 0) < 3 * 86400000) { continue }      // nothing happened since: a quiet project is not gone over again and again
      try { look(b); return } catch {}                     // one at a time
    }
  }

  // ───────── Going back ─────────
  // The files as they are when a message is sent, kept as a git object. Runs beside the start of the round: the model takes longer to answer than git to look
  function snap(a, t, cwd) {          // → its sha, '' when there is none. t: the message it belongs to, 0 for none
    if (!repoInfo(cwd)) return null
    return core.snapshotAsync(cwd, h.idxFile(a, '-r')).then(sha => { if (t && sha && S() && h.alive(a)) h.note(a, { role: 'snap', of: t, sha, dir: cwd }); return sha }, () => '')
  }
  // Only for the folder it was made in: a chat can go on in another one, when its workspace or its own branch is gone
  const snapOf = (list, t, dir) => list.find(e => e.role === 'snap' && e.of === t && e.dir === dir)
  const at = (list, t) => { const i = list.findIndex(e => e.role === 'user' && e.t === t); if (i < 0) throw new Error('That message is no longer there'); return i }
  function rewindInfo(a, t) {
    const list = h.readLog(a.id), i = at(list, t), dir = h.dirOf(a), s = snapOf(list, t, dir), p = a.engine === 'claude' ? bt.resumePoint(list, i) : null
    let files = null
    if (s && repoInfo(dir)) try { files = core.changedSince(dir, s.sha, h.idxFile(a, '-r')) } catch {}
    return { exact: !!p, files, text: list[i].text }
  }
  // A chat that goes on from before the message at t, or from its end. The session is picked up at that point when the CLI can; otherwise the next
  // message carries what was said so far
  function pickUp(c, src, list, i) {
    const p = src.engine === 'claude' ? bt.resumePoint(list, i) : null
    for (const k of ['sessionId', 'sessionCwd', 'context', 'given', 'costMark', 'fork', 'carry']) c[k] = undefined
    if (p && p.sid) { c.sessionId = p.sid; c.sessionCwd = src.sessionCwd; c.given = src.given; c.fork = { at: p.at }; c.carry = undefined }
    else if (!p || !p.fresh) c.carry = bt.digest(list.slice(0, i)) || undefined
  }
  // What a chat has of its own, for one that is made from it
  const ownOf = a => Object.fromEntries((a.bee ? ['permission', 'engine', 'model', 'effort', 'ultra', 'depth', 'space', 'workspace'] : []).filter(k => Object.hasOwn(a, k) && a[k] !== undefined).map(k => [k, a[k]]))
  // The first n entries are in the other chat too: marked, so that rounds and cost are not counted twice
  const copyOf = (list, n) => list.map((e, k) => JSON.stringify(k < n ? { ...e, copy: true } : e) + '\n').join('')
  function rewind(a, t, o = {}) {
    if (h.busy(a.id)) throw new Error('Stop this round first')
    h.untidy(a)
    const list = h.readLog(a.id), i = at(list, t), dir = h.dirOf(a), s = snapOf(list, t, dir)
    let keep
    if (o.files) {
      if (!s) throw new Error('The files of this folder were not kept for this message')
      if (h.dirBusy(a)) throw new Error('Another bee is working in this folder. Wait until it is done')
      keep = core.snapshot(dir, h.idxFile(a, '-r'))
      const n = core.restoreTo(dir, s.sha, keep, h.idxFile(a, '-r'))
      h.noteChanges(a)
      if (!o.chat) { h.log(a, { role: 'system', text: `Files put back to how they were at ${new Date(t).toTimeString().slice(0, 5)} (${n} changed)`, keep }); return { text: '' } }
    }
    if (!o.chat) return { text: '' }
    const bee = h.beeFor(a)
    if (list.slice(i).some(e => e.role === 'assistant')) {                    // what is cut off stays as a chat of its own
      const c = h.newChat(bee, { title: `${a.bee ? a.title || 'Chat' : 'Home Chat'} before going back`.slice(0, 80), ctx: { why: 'chat' }, ...ownOf(a), lastEndAt: a.lastEndAt, tail: a.tail,
        sessionId: a.sessionId, sessionCwd: a.sessionCwd, context: a.context, given: a.given, costMark: a.costMark, fork: a.fork, carry: a.carry })
      fs.writeFileSync(h.logFile(c.id), copyOf(list, i))
    }
    // As a new file in its place: who read the log up to here before (the outputs, main.js) sees that it is another one
    fs.writeFileSync(h.logFile(a.id) + '.new', list.slice(0, i).map(e => JSON.stringify(e) + '\n').join('')); fs.renameSync(h.logFile(a.id) + '.new', h.logFile(a.id))
    pickUp(a, a, list, i)
    a.status = 'idle'; a.asks = []; delete a.limit
    const last = list.slice(0, i).filter(e => ['user', 'assistant'].includes(e.role)).pop()
    a.tail = last ? [cut(last.text, 90)] : []
    h.log(a, { role: 'system', text: `Went back to before this point${o.files ? ', files included' : ''}. What came after is kept in another chat`, ...(keep ? { keep } : {}) })
    h.send('log-changed', a.id); h.push()
    return { text: list[i].text }
  }
  function fork(a, t) {
    if (h.busy(a.id) && !t) throw new Error('Wait for this round to finish, or fork from an earlier message')
    h.untidy(a)
    const list = h.readLog(a.id), i = t ? at(list, t) : list.length
    const c = h.newChat(h.beeFor(a), { title: `${a.bee ? a.title || 'Chat' : 'Home Chat'} (fork)`.slice(0, 80), ctx: { why: 'chat' }, ...ownOf(a), tail: a.tail })
    fs.writeFileSync(h.logFile(c.id), copyOf(list.slice(0, i), i))
    pickUp(c, a, list, i)
    h.log(c, { role: 'system', text: `Forked from ${a.bee ? a.title || 'another chat' : 'the Home Chat'}` })
    return { id: c.id, text: t ? list[i].text : '' }
  }

  // ───────── Workspaces ─────────
  const spacesPush = () => { h.save(); h.send('spaces', S().spaces) }
  const spaceById = id => { const s = S().spaces.find(x => x.id === id); if (!s) throw new Error('This workspace no longer exists'); return s }
  // A branch that is only behind its origin: work starts from the origin, not from where this Mac last left it. Offline, or with no origin, it is taken as it is here
  async function fresh(top, b) {
    if (!tryGit(top, ['remote', 'get-url', 'origin'])) return b
    try { await h.pexec('git', ['fetch', 'origin', `+refs/heads/${b}:refs/remotes/origin/${b}`], top, 20000) } catch { return b }
    const far = `origin/${b}`
    return tryGit(top, ['merge-base', '--is-ancestor', b, far]) !== null && tryGit(top, ['rev-list', '--count', `${b}..${far}`]) !== '0' ? far : b
  }
  const slugOf = (...names) => { for (const n of names) { const s = core.slug(n); if (s !== 'bee' || /bee/i.test(n)) return s.slice(0, 50) } return 'work-' + uid(2) }          // a name without a Latin letter gives no slug
  const placeFor = (top, slug) => { let dir = path.join(path.dirname(top), '.hive-worktrees', `${path.basename(top)}-${slug}`), n = 2; while (fs.existsSync(dir)) dir = dir.replace(/(-\d+)?$/, '-' + n++); fs.mkdirSync(path.dirname(dir), { recursive: true }); return dir }
  const samePath = (a, b) => { try { return fs.realpathSync(a) === fs.realpathSync(b) } catch { return false } }
  // A workspace on a branch that is there already, on this Mac or on the server. One that is open in a folder of its own brings that folder along, and it is left there when the workspace goes
  async function spaceHave(p, info, bee, o) {
    tryGit(info.top, ['worktree', 'prune'])
    const all = await gits.refs(info.top), r = all.find(x => x.ref === o.have)
    if (!r) throw new Error('That branch is not there any more')
    const mine = all.find(x => !x.remote && x.name === r.name), at = mine && mine.at, dup = at && S().spaces.find(x => samePath(x.path, at))
    if (dup) { const c = S().chats.filter(x => x.space === dup.id).sort((x, y) => chatAt(y) - chatAt(x))[0] || spaceChat(dup, bee, dup.name); return { id: dup.id, chat: c.id, was: true } }
    if (at && samePath(at, info.top)) throw new Error(`The main folder is on ${r.name}. Work there, or start a new branch from it`)
    const name = cut(o.name, 60) || cut(r.name, 60), dir = at || placeFor(info.top, slugOf(r.name, name))
    if (!at) {
      await h.pexec('git', ['worktree', 'add', ...(mine ? [dir, r.name] : ['--track', '-b', r.name, dir, r.ref])], info.top)
      // one that is only behind the server goes on from there
      const far = mine && tryGit(dir, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])
      if (far) { const i = far.indexOf('/'); try { await h.pexec('git', ['fetch', far.slice(0, i), far.slice(i + 1)], dir, 20000) } catch {} tryGit(dir, ['merge', '--ff-only', far]) }
    }
    return spaceMade(p, bee, o, { name, branch: r.name, path: dir, base: await gits.baseOf(info.top, r.name), ...(at ? { kept: true } : {}) }, at ? `A workspace in ${at}, where ${r.name} was open already` : `New workspace on the branch ${r.name}${mine ? '' : `, from ${r.ref}`}`)
  }
  function spaceMade(p, bee, o, x, say) {
    const s = { id: 'w' + uid(), project: p.id, ...x, createdAt: Date.now() }
    S().spaces.push(s); spacesPush()
    const c = spaceChat(s, bee, s.name)
    h.log(c, { role: 'system', text: say })
    s.todo = { chat: c.id, first: String(o.first || '').trim() }
    spaceUp(s)
    return { id: s.id, chat: c.id }
  }
  async function spaceNew(o) {
    const p = h.needProject(o.project), info = repoInfo(p.path), bee = o.bee ? h.byId(o.bee) : h.hostFor(p), name = cut(o.name, 60), ok = (b, known) => core.validBranch(b) || (known ? has(b) || !!tryGit(info.top, ['rev-parse', '--verify', '-q', 'refs/remotes/' + b]) : tryGit(info.top, ['check-ref-format', '--branch', b]) === b)
    if (!info) throw new Error('This project is not a git repo, so it has only its one folder')
    if (!headOf(info.top)) throw new Error('The repo has no commits yet. Commit once first')
    if (!bee) throw new Error('This bee no longer exists')
    if (o.have) return spaceHave(p, info, bee, o)
    if (!name) throw new Error('Give the workspace a name')
    const slug = slugOf(name)
    let branch = String(o.branch || '').trim() || slug
    const has = b => !!tryGit(info.top, ['rev-parse', '--verify', '-q', 'refs/heads/' + b])
    if (!ok(branch)) throw new Error('That branch name cannot be used')
    const base = String(o.base || '').trim()
    if (base && !ok(base, true)) throw new Error('That base branch cannot be used')
    const link = o.link && o.link.number ? { kind: o.link.kind === 'pr' ? 'pr' : 'issue', number: +o.link.number, title: cut(o.link.title, 200), url: /^https:\/\//.test(o.link.url) ? String(o.link.url).slice(0, 300) : '' } : undefined
    const dir = placeFor(info.top, slug)
    tryGit(info.top, ['worktree', 'prune'])
    let from = 'HEAD', off = ''
    if (link && link.kind === 'pr') { await h.pexec('git', ['fetch', 'origin', `pull/${link.number}/head`], info.top); from = 'FETCH_HEAD'; if (!o.branch) branch = `pr-${link.number}` }
    else if (!base || has(base)) { const b = base || tryGit(info.top, ['symbolic-ref', '--short', '-q', 'HEAD']); if (b) from = off = await fresh(info.top, b) }
    else {
      const srv = (tryGit(info.top, ['remote']) || '').split('\n').find(r => r && base.startsWith(r + '/')), there = srv && base.slice(srv.length + 1)
      if (there) try { await h.pexec('git', ['fetch', srv, `+refs/heads/${there}:refs/remotes/${base}`], info.top, 20000) } catch {}          // as it is there now; offline, as it was last seen
      from = off = base; if (!tryGit(info.top, ['rev-parse', '--verify', '-q', base])) { await h.pexec('git', ['fetch', 'origin', base], info.top); from = 'FETCH_HEAD'; off = `origin/${base}` }
    }
    if (has(branch)) { if (o.branch && !link) from = ''; else { let k = 2; while (has(`${branch}-${k}`)) k++; branch = `${branch}-${k}` } }
    await h.pexec('git', from ? ['worktree', 'add', '--no-track', '-b', branch, dir, from] : ['worktree', 'add', dir, branch], info.top)
    return spaceMade(p, bee, o, { name, branch, path: dir, base: off || tryGit(info.top, ['symbolic-ref', '--short', '-q', 'HEAD']) || '', ...(link ? { link } : {}) }, `New workspace on the branch ${branch}${/^origin\//.test(off) && from ? `, from ${off} as it is now` : ''}`)
  }
  // The project's setup command, then the first message. todo is kept until both are done, so that quitting in between loses neither
  const upping = new Set()
  async function spaceUp(s) {
    const c = h.anyId(s.todo.chat), first = s.todo.first, p = h.needProject(s.project)
    if (p.setup) {                                          // the chat can be read and written to while this runs
      upping.add(s.id)
      if (c) h.log(c, { role: 'system', text: `Setting it up: ${p.setup}` })
      const r = await h.shell(p.setup, c ? c.workspace : s.path, 15 * 60000)
      upping.delete(s.id)
      if (c && h.alive(c)) h.log(c, r.code === 0 ? { role: 'system', text: 'Set up' } : { role: 'error', text: `The setup command failed (${r.code}): ${r.out.slice(-600)}` })
    }
    delete s.todo; spacesPush()
    if (first && c && h.alive(c)) { h.run(c, first, 'chat'); h.push() }
  }
  const spacesUp = () => { for (const s of S().spaces) if (s.todo && !upping.has(s.id)) { if (fs.existsSync(s.path) && S().projects.some(p => p.id === s.project)) spaceUp(s); else delete s.todo } }
  function spaceChat(s, bee, title) {
    const p = h.needProject(s.project), info = repoInfo(p.path)
    return h.newChat(bee, { space: s.id, workspace: path.join(s.path, info ? info.prefix : ''), changes: null, ...(title ? { title } : {}) })
  }
  const spaceDirty = s => { if (!fs.existsSync(s.path)) return false; const r = tryGit(s.path, ['status', '--porcelain']); return r === null || !!r }          // git cannot tell: say it has something to lose
  const spaceAhead = s => (s.base ? +(tryGit(s.path, ['rev-list', '--count', `${s.base}..HEAD`]) || 0) : 0)
  function spaceInfo(id) { const s = spaceById(id); return { dirty: !s.kept && spaceDirty(s), ahead: spaceAhead(s), kept: !!s.kept } }
  function spaceRemove(id) {
    const s = spaceById(id), p = S().projects.find(x => x.id === s.project), mine = S().chats.filter(c => c.space === s.id)
    if (mine.some(c => h.busy(c.id))) throw new Error('A chat in it is still at work. Stop it first')
    if (upping.has(s.id)) throw new Error('Its setup command is still running. Wait until it is done')
    for (const c of mine) if (c.status === 'sleeping' || (c.queue || []).length || (c.limit && c.limit.until)) h.actions.stop(c)      // what was to go on in this folder does not go on in another
    const top = p && (repoInfo(p.path) || {}).top
    if (top && !s.kept) { try { git(top, ['worktree', 'remove', '--force', s.path]) } catch { fs.rmSync(s.path, { recursive: true, force: true }); tryGit(top, ['worktree', 'prune']) } }
    // its chats stay to be read, and go on in the bee's own folder; the branch is kept
    for (const c of mine) { for (const k of ['space', 'workspace', 'changes']) delete c[k]; h.newStart(c); h.log(c, { role: 'system', text: `The workspace ${s.name} was removed; its branch ${s.branch}${s.kept ? ` and the folder ${s.path} are` : ' is'} kept. This chat goes on in ${h.beeFor(c).task}` }) }
    S().spaces = S().spaces.filter(x => x !== s); spacesPush(); h.push()
  }
  function spaceRename(id, name) { const s = spaceById(id); s.name = cut(name, 60) || s.name; spacesPush() }

  // ───────── GitHub ─────────
  const ghCache = new Map()
  async function gh(args, dir, ms) { if (!core.onPath('gh')) throw new Error('This needs the GitHub CLI (gh), which was not found on this Mac'); return h.pexec('gh', args, dir, ms) }
  async function ghItems(projectId, kind, fresh) {
    const p = h.needProject(projectId), k = `${p.id} ${kind}`, hit = ghCache.get(k)
    if (hit && !fresh && Date.now() - hit.at < 120000) return hit.items
    if (!repoInfo(p.path) || !tryGit(p.path, ['remote', 'get-url', 'origin'])) throw new Error('This project has no GitHub repository')
    const raw = JSON.parse(await gh([kind === 'pr' ? 'pr' : 'issue', 'list', '--limit', '60', '--json', kind === 'pr' ? 'number,title,url,author,updatedAt,headRefName,isDraft,reviewDecision,body' : 'number,title,url,author,updatedAt,labels,body'], p.path))
    const items = raw.map(x => ({ kind, number: x.number, title: cut(x.title, 200), url: x.url, by: (x.author && x.author.login) || '', t: Date.parse(x.updatedAt) || 0, labels: (x.labels || []).map(l => ({ name: l.name, color: l.color })).slice(0, 5), draft: !!x.isDraft, review: x.reviewDecision || '', branch: x.headRefName || '', body: String(x.body || '').slice(0, 6000) }))
    ghCache.set(k, { at: Date.now(), items })
    return items
  }
  // A check that ran again is listed once per run: only the latest of each name says how it stands now
  const latest = l => { const by = new Map(); for (const c of l) { const k = `${c.workflowName || ''}|${c.name || c.context}`, at = x => Date.parse(x.startedAt || x.completedAt || x.createdAt || 0) || 0, was = by.get(k); if (!was || at(c) >= at(was)) by.set(k, c) } return [...by.values()] }
  const checkOf = c => { const st = String(c.conclusion || c.state || c.status || '').toUpperCase(); return { name: cut(c.name || c.context, 100), link: c.detailsUrl || c.targetUrl || '', st: ['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(st) ? 'ok' : ['FAILURE', 'ERROR', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE'].includes(st) ? 'bad' : 'wait' } }
  async function prStatus(a) {
    const dir = h.dirOf(a)
    if (!repoInfo(dir) || !core.onPath('gh') || !tryGit(dir, ['remote', 'get-url', 'origin'])) return { none: true }
    let o
    try { o = JSON.parse(await gh(['pr', 'view', '--json', 'number,title,url,state,isDraft,mergeable,reviewDecision,statusCheckRollup'], dir)) } catch { return { none: true } }
    return { number: o.number, title: o.title, url: o.url, state: o.isDraft && o.state === 'OPEN' ? 'DRAFT' : o.state, conflict: o.mergeable === 'CONFLICTING', review: o.reviewDecision || '', checks: latest(o.statusCheckRollup || []).map(checkOf) }
  }
  async function fixChecks(a) {
    const pr = await prStatus(a), bad = (pr.checks || []).filter(c => c.st === 'bad').slice(0, 5), dir = h.dirOf(a)
    if (!bad.length) throw new Error('No check has failed')
    for (const c of bad) {
      const job = /\/job\/(\d+)/.exec(c.link), run = /\/runs\/(\d+)/.exec(c.link)
      if (!job && !run) continue
      try { c.log = (await gh(['run', 'view', ...(job ? ['--job', job[1]] : [run[1]]), '--log-failed'], dir)).split('\n').map(l => l.replace(/^[^\t]*\t[^\t]*\t/, '').replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z /, '')).slice(-150).join('\n').slice(-12000) } catch {}
    }
    h.actions.run(a, bt.fixPrompt(pr, bad))
  }
  async function commitText(a) {
    const c = await h.changes(a)
    if (!c.repo || !c.files.length) throw new Error('There is nothing to commit')
    const out = await h.once(bt.commitPrompt(c.files.map(f => `${f.file} +${f.add} -${f.del}`).join('\n'), c.diff, tryGit(c.dir, ['log', '-8', '--format=%s']) || ''), { ...h.chore(), bare: true, timeout: 120000 })
    return { text: String(out).trim().replace(/^```\w*\n?|\n?```$/g, '').trim().slice(0, 4000) }
  }
  async function prText(a) {
    const dir = h.dirOf(a), def = (tryGit(dir, ['symbolic-ref', '--short', '-q', 'refs/remotes/origin/HEAD']) || 'origin/main'), base = tryGit(dir, ['merge-base', def, 'HEAD'])
    if (!base) return { title: '', body: '' }
    const commits = tryGit(dir, ['log', '--format=%s%n%b', `${base}..HEAD`]) || ''
    if (!commits.trim()) return { title: '', body: '' }
    const o = garden.parseJson(await h.once(bt.prPrompt(h.branchOf(dir), commits.slice(0, 8000), tryGit(dir, ['diff', '--stat', base, 'HEAD']) || '', tryGit(dir, ['diff', base, 'HEAD']) || ''), { ...h.chore(), bare: true, timeout: 120000 }))
    return { title: cut(o.title, 120), body: String(o.body || '').trim().slice(0, 20000) }
  }

  // ───────── A bee from a folder that belongs to another agent ─────────
  // The role from SOUL.md, AGENTS.md or CLAUDE.md, the memory from MEMORY.md, the skills from skills/. Only read; nothing in the folder is changed
  function peek(dir) {
    const read = f => { try { const p = path.join(dir, f), st = fs.statSync(p); return st.isFile() && st.size < 400000 ? fs.readFileSync(p, 'utf8').trim() : '' } catch { return '' } }
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error('That folder does not exist')
    const from = ['SOUL.md', 'IDENTITY.md', 'AGENTS.md', 'CLAUDE.md'].find(f => read(f)), soul = from ? read(from) : ''
    const mem = ['MEMORY.md', 'memory/MEMORY.md'].find(f => read(f)), skills = []
    for (const base of ['skills', '.claude/skills']) { let names = []; try { names = fs.readdirSync(path.join(dir, base)) } catch {} for (const n of names) if (garden.SKILL_NAME.test(n) && read(`${base}/${n}/SKILL.md`) && !skills.some(s => s.name === n)) skills.push({ name: n, raw: read(`${base}/${n}/SKILL.md`) }) }
    return { dir, name: cut((/^#\s+(.{1,24})$/m.exec(soul) || [])[1] || path.basename(dir), 24), from: from || '', soul: soul.slice(0, 8000), cut: soul.length > 8000, memFrom: mem || '', memory: mem ? read(mem).slice(0, 40000) : '', skills: skills.slice(0, 40) }
  }
  function adopt(bee, dir) {
    const p = peek(dir), root = h.wsRoot()
    let n = 0
    if (p.memory) { garden.writeMemory(root, bee.id, p.memory, 'import'); layers.save(root, bee.id, layers.fromPage(p.memory, h.today())) }
    for (const s of p.skills) if (!garden.listSkills(root).some(x => x.name === s.name)) { garden.saveSkill(root, s.name, s.raw); garden.setScope(root, s.name, { bees: [bee.id] }); n++ }
    h.log(bee, { role: 'system', text: `Imported from ${dir}: ${[p.from && 'its role', p.memory && 'its memory', n && `${n} skill${n === 1 ? '' : 's'}`].filter(Boolean).join(', ') || 'nothing found'}` })
    h.send('garden-changed')
  }

  // ───────── Hooks for main.js ─────────
  // A round ended. r: {clean, reply (all it said), last (its final message), err, ms, interrupted}. → true when nothing should be reported about it
  function after(a, r) {
    // a message the limit turned away is still to be done, also when another one went well since: it goes out now
    const l = r.clean && a.limit && a.limit.until && a.limit.again ? a.limit : null, done = after1(a, r)
    if (l && !a.limit) a.limit = { ...l, until: Math.min(l.until, Date.now() - LATER) }
    return done
  }
  function after1(a, r) {
    const ctx = a.ctx || {}, hush = r.clean && !!ctx.auto && bt.quiet(r.last)
    if (r.clean && a.limit) delete a.limit
    if (hush) a.quiet = true; else delete a.quiet         // not shown as unread
    const x = ctx.auto && S().autos.find(k => k.id === ctx.auto), rec = x && (x.runs || []).find(k => k.id === ctx.autoRun)
    if (rec && !(a.limit && a.limit.until)) {
      Object.assign(rec, { st: hush ? 'quiet' : r.clean ? 'done' : a.status === 'stopped' || r.interrupted ? 'stopped' : a.status === 'sleeping' ? 'running' : 'error', ms: Date.now() - rec.t, text: hush ? '' : lastLine(r.clean ? r.last : r.err) })
      autosPush()
    }
    const got = answers.get(a.id), wait = a.status === 'sleeping' || (a.limit && a.limit.until)
    if (wait && !got && a.kind !== 'look') return hush      // it goes on later. Another bee does not wait that long for its answer, and looking around is not worth it
    if (wait) { delete a.limit; a.status = 'idle' }
    if (a.kind === 'look') { lookDone(a, r.reply, r.clean); return true }
    if (got) { answers.delete(a.id); got({ ok: r.clean && !!r.reply.trim(), text: r.clean ? r.last || r.reply : r.err }) }
    if (!r.interrupted) tellJob(a, r.clean ? 'finished' : a.status === 'stopped' ? 'was stopped' : 'failed', r.last || r.err)
    return hush || a.kind === 'ask'
  }
  // The bee that handed something over hears how it ended, once
  function tellJob(a, how, text) {
    if (a.kind !== 'job' || a.told) return
    a.told = true
    const c = h.anyId(a.from), name = h.beeFor(a).name
    if (!c) return
    if (a.back) h.run(c, `${name} ${how} what you handed over ("${cut(a.title, 100)}"). Its result:\n\n${(text || '(nothing)').slice(-12000)}`, c.kind === 'room' ? 'room' : 'bee', { ...(c.kind === 'room' ? { room: c.room, free: true } : {}), from: name, show: `${name} ${how}: ${lastLine(text)}`, evDepth: (a.ctx || {}).evDepth })
    else h.log(c, { role: 'system', text: `${name} ${how}: ${lastLine(text)}`, to: a.id })
  }
  // A chat is stopped before its turn, given up on, or deleted: no round will end that says so, so whoever waits for it is told here
  function over(a, why, how = 'was stopped') {
    const got = answers.get(a.id)
    if (got) { answers.delete(a.id); got({ ok: false, text: why }) }
    closeAsks(a)
    for (const x of S().autos) for (const r of x.runs || []) if (r.st === 'running' && r.chat === a.id) { r.st = 'stopped'; autosPush() }
    tellJob(a, how, why)
  }
  // a bee is deleted: what belongs to it goes with it
  function gone(a) {
    S().autos = S().autos.filter(x => x.bee !== a.id); S().ideas = S().ideas.filter(x => x.bee !== a.id)
    for (const t of S().tasks) if (t.bee === a.id) t.bee = ''
    S().tasks = S().tasks.filter(t => t.bee || t.status !== 'done')
    autosPush(); ideasPush(); tasksPush()
  }
  function tick(now = new Date()) {
    limitTick(+now); autoTick(now); lookTick(+now)
    const was = S().ideas.length                           // an idea nobody picked up leaves after two weeks, one that was dismissed after three months
    S().ideas = S().ideas.filter(x => +now - (x.off || x.t) < (x.off ? 90 : 14) * 86400000)
    if (S().ideas.length !== was) ideasPush()
  }

  return { latest, tool, acts, ask, answer, closeAsks, over, autoGoing, limitHit, limitSet, limitGo, after, gone, tick, spacesUp, autoTick, autoRun, autoSave, autoSet, autoById, taskAdd, taskSet, taskDrop, taskStart, memUndo, remember, look, ideaDo, snap, rewindInfo, rewind, fork,
    spaceNew, spaceChat, spaceInfo, spaceRemove, spaceRename, ghItems, prStatus, fixChecks, commitText, prText, peek, adopt }
}
