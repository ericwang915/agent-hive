// Unit tests: node test.js → ok
'use strict'
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process')
const core = require('./core'), Team = require('./team'), garden = require('./garden'), common = require('./common')
const { slotKey, command, makeParser, usageOf, relayPlan } = core
const eq = assert.deepStrictEqual
let A0
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hive-test-')))
const at = s => new Date(s)

// ───────── slotKey ─────────
{
  const daily = { mode: 'daily', time: '09:00' }
  eq(slotKey(daily, at('2026-11-17T08:59')), null)
  eq(slotKey(daily, at('2026-11-17T09:00')), '2026-11-17 09:00')
  eq(slotKey(daily, at('2026-11-17T22:30')), '2026-11-17 09:00')           // later the same day is still the same key (missed runs catch up)
  eq(slotKey({ mode: 'weekdays', time: '09:00' }, at('2026-11-21T10:00')), null)   // Saturday
  eq(slotKey({ mode: 'weekdays', time: '09:00' }, at('2026-11-20T10:00')), '2026-11-20 09:00')
  const weekly = { mode: 'weekly', time: '09:00', days: [3] }
  eq(slotKey(weekly, at('2026-11-17T10:00')), null)                        // Tuesday
  eq(slotKey(weekly, at('2026-11-18T10:00')), '2026-11-18 09:00')          // Wednesday
  const monthly = { mode: 'monthly', time: '09:00', dom: 31 }
  eq(slotKey(monthly, at('2026-11-30T10:00')), '2026-11-30 09:00')         // November has no 31st → last day
  eq(slotKey(monthly, at('2026-12-30T10:00')), null)
  eq(slotKey(monthly, at('2026-12-31T10:00')), '2026-12-31 09:00')
  const iv = { mode: 'interval', every: 30 }
  eq(slotKey(iv, at('2026-11-17T10:01')), slotKey(iv, at('2026-11-17T10:29')))
  assert.notStrictEqual(slotKey(iv, at('2026-11-17T10:29')), slotKey(iv, at('2026-11-17T10:31')))
  const adhoc = { mode: 'adhoc', at: '2026-11-17T15:00' }
  eq(slotKey(adhoc, at('2026-11-17T14:59')), null)
  eq(slotKey(adhoc, at('2026-11-17T15:00')), 'adhoc 2026-11-17T15:00')
  eq(slotKey(adhoc, at('2026-11-19T08:00')), 'adhoc 2026-11-17T15:00')
  eq(slotKey({ mode: 'manual' }, new Date()), null)
}

// ───────── nextRun / whenText agree with slotKey ─────────
{
  const now = at('2026-11-17T10:00')          // Tuesday
  const w = s => common.whenText(common.nextRun(s, now), now)
  eq(w({ mode: 'daily', time: '09:00' }), 'Tomorrow 09:00')
  eq(w({ mode: 'daily', time: '18:00' }), 'Today 18:00')
  eq(w({ mode: 'weekly', time: '09:00', days: [3] }), 'Tomorrow 09:00')
  eq(w({ mode: 'weekly', time: '09:00', days: [5] }), 'Fri 09:00')
  eq(common.whenText(common.nextRun({ mode: 'weekly', time: '09:00', days: [3] }, at('2026-11-19T10:00')), at('2026-11-19T10:00')), 'Wed 09:00')
  eq(w({ mode: 'monthly', time: '09:00', dom: 31 }), '11-30 09:00')
  eq(w({ mode: 'weekdays', time: '09:00' }), 'Tomorrow 09:00')
  eq(common.nextRun({ mode: 'adhoc', at: '2026-11-01T09:00' }, now), null)
  eq(common.nextRun({ mode: 'manual' }, now), null)
  eq(common.nextRun({ mode: 'adhoc', at: '2026-11-17T12:00' }, now).getHours(), 12)
  for (const s of [{ mode: 'daily', time: '09:00' }, { mode: 'weekly', time: '07:30', days: [0, 4] }, { mode: 'monthly', time: '23:10', dom: 30 }, { mode: 'weekdays', time: '12:00' }]) {
    const n = common.nextRun(s, now)
    assert.ok(slotKey(s, n), 'slotKey should fire at the nextRun time')
    eq(slotKey(s, new Date(n.getTime() - 60000)) === slotKey(s, n), false)
  }
  eq(common.nextRun({ mode: 'interval', every: 30 }, now).getTime(), at('2026-11-17T10:30').getTime())
  { // outputs: what a bee wrote, named or linked
    const o = require('./outputs')
    eq([o.kindOf('a/b/Report.PDF'), o.kindOf('x.png'), o.kindOf('main.py'), o.kindOf('noext'), o.canOpen('a.pdf'), o.canOpen('run.sh'), o.canOpen('page.html'), o.canOpen('Tool.app')], ['doc', 'image', 'code', 'code', true, false, false, false])
    eq([o.siteOf('https://docs.google.com/presentation/d/1/edit'), o.siteOf('https://claude.ai/artifact/abc'), o.siteOf('https://github.com/a/b/pull/7'), o.siteOf('https://www.example.com/x')], ['Google Slides', 'Claude artifact', 'Pull request', 'example.com'])
    const got = o.scan([
      { role: 'tool', name: 'Write', input: { file_path: '/w/report.md', content: 'x' }, t: 5 }, { role: 'tool', name: 'Read', input: { file_path: '/w/secret.txt' }, t: 6 }, { role: 'tool', name: 'Edit', input: { file_path: '/w/report.md' }, t: 9 },
      { role: 'assistant', t: 10, text: '画了每日趋势图，保存在 `tmp/sg_daily.png`。PDF 在 `~/out/周报 v2.pdf`，另见 [Q4 deck](https://docs.google.com/presentation/d/1AbC/edit#slide=id.p).\n链接：https://claude.ai/artifact/xyz。 Also (see https://example.com/a_(b)). Not a file: version 1.2.pdfx or http://localhost:3000/x.pdf' },
      { role: 'assistant', t: 12, text: 'Updated tmp/sg_daily.png again and https://claude.ai/artifact/xyz' }, { role: 'assistant', sub: true, t: 13, text: 'sub.pdf' }, { role: 'user', t: 14, text: 'user.pdf https://user.example' }])
    eq(got.filter(x => x.kind === 'file').map(x => [x.path, x.t, x.via]), [['/w/report.md', 9, 'wrote'], ['tmp/sg_daily.png', 12, 'named'], ['~/out/周报 v2.pdf', 10, 'named']])
    eq(got.filter(x => x.kind === 'link').map(x => [x.url, x.site, x.label, x.t]), [['https://docs.google.com/presentation/d/1AbC/edit#slide=id.p', 'Google Slides', 'Q4 deck', 10], ['https://claude.ai/artifact/xyz', 'Claude artifact', '', 12], ['https://example.com/a_(b)', 'example.com', '', 10]])
    // read in two parts, as the log grows: the same as in one go
    const rows = [{ role: 'tool', name: 'Write', input: { file_path: '/w/a.md' }, t: 1 }, { role: 'assistant', t: 2, text: 'In `b.png`, see [Deck](https://docs.google.com/presentation/d/1/edit)' }, { role: 'assistant', t: 3, text: 'Again /w/a.md, b.png and https://docs.google.com/presentation/d/1/edit' }]
    const by = l => l.map(x => [x.path || x.url, x.t, x.via, x.label]).sort()
    for (const k of [0, 1, 2, 3]) eq(by(o.merge(o.scan(rows.slice(0, k)), o.scan(rows.slice(k)))), by(o.scan(rows)))
  }
  { // event triggers
    const ev = require('./events'), bees = [{ id: 'a', name: 'Mochi' }, { id: 'b', name: 'Pip' }]
    eq(ev.parseEvent({ type: 'commit', branch: ' main ', remote: 1 }), { type: 'commit', cooldown: 5, branch: 'main', remote: true }); assert.throws(() => ev.parseEvent({ type: 'commit', branch: '--upload-pack=x' }), /branch name/); assert.throws(() => ev.parseEvent({ type: 'commit', branch: 'a b' }), /branch name/)
    eq(ev.parseEvent({ type: 'github', what: ['ci', 'pr', 'zz'], cooldown: 0 }), { type: 'github', cooldown: 0, what: ['pr', 'ci'] }); assert.throws(() => ev.parseEvent({ type: 'github', what: [] }), /at least one/)
    eq(ev.parseEvent({ type: 'bee', ids: ['a', 'b', 'gone', 'a'], on: 'error', cooldown: 99999 }, bees, 'b'), { type: 'bee', cooldown: 1440, ids: ['a'], on: 'error' }); assert.throws(() => ev.parseEvent({ type: 'bee', ids: ['b'] }, bees, 'b'), /Pick the bee/)
    eq([common.schedText({ mode: 'event', event: { type: 'commit', branch: 'main', remote: true } }), common.eventText({ type: 'github', what: ['pr', 'ci'] }), common.eventText({ type: 'bee', ids: ['a'], on: 'error' }, id => 'Mochi'), common.eventText({ type: 'bee', ids: ['a'], on: 'done' })], ['On commit to main (remote)', 'On GitHub: new PR, CI failure', 'When Mochi fails', 'When a bee finishes'])
    eq(common.nextRun({ mode: 'event', event: {} }), null)
    // GitHub: the first look only takes note; later looks report what is new, once
    const what = ['pr', 'comment', 'ci'], t0 = Date.parse('2026-11-18T10:00:00Z')
    const s1 = { prs: [{ number: 1, title: 'Old', url: 'u1' }], runs: [{ databaseId: 9, status: 'completed', conclusion: 'failure', name: 'test' }], comments: [{ created_at: '2026-11-18T09:00:00Z', body: 'old', user: { login: 'x' } }] }
    const d1 = ev.ghDiff(undefined, s1, what, t0); eq([d1.lines, d1.st.prs, d1.st.runs, d1.st.since], [[], [1], [9], t0])
    const s2 = { prs: [{ number: 1, title: 'Old' }, { number: 2, title: 'Add  export', author: { login: 'eve' }, url: 'u2' }], runs: [{ databaseId: 9, status: 'completed', conclusion: 'failure', name: 'test' }, { databaseId: 10, status: 'completed', conclusion: 'success', name: 'test' }, { databaseId: 11, status: 'completed', conclusion: 'failure', name: 'lint', headBranch: 'main', url: 'r11' }, { databaseId: 12, status: 'in_progress', conclusion: '' }],
      comments: [{ created_at: '2026-11-18T09:00:00Z', body: 'old' }, { created_at: '2026-11-18T10:05:00Z', body: 'please\nfix this', user: { login: 'eve' }, html_url: 'c1' }] }
    const d2 = ev.ghDiff(d1.st, s2, what, t0 + 1); eq(d2.lines, ['New pull request #2: Add export (by eve) u2', 'CI failed: lint on main r11', 'New comment by eve: please fix this c1'])
    eq(ev.ghDiff(d2.st, s2, what, t0 + 2).lines, []); eq(ev.ghDiff(d1.st, s2, ['ci'], t0).lines, ['CI failed: lint on main r11'])
    // another bee finishing
    const w = { id: 'b', schedule: { mode: 'event', event: { type: 'bee', ids: ['a'], on: 'error' } } }
    eq([ev.beeMatch(w, { id: 'a' }, 'error'), ev.beeMatch(w, { id: 'a' }, 'done'), ev.beeMatch(w, { id: 'c' }, 'error'), ev.beeMatch({ ...w, id: 'a' }, { id: 'a' }, 'error'), ev.beeMatch({ id: 'b', schedule: { mode: 'daily' } }, { id: 'a' }, 'error')], [true, false, false, false, false])
    eq(ev.eventPrompt(' Review it ', 'New commits on main:', ['abc fix']), 'Review it\n\n--- What happened ---\nNew commits on main:\nabc fix')
  }
  eq(common.schedText({ mode: 'weekly', time: '09:00', days: [1, 2, 3, 4, 5] }), 'Weekdays 09:00'); eq(common.schedText({ mode: 'weekly', time: '08:30', days: [6, 0] }), 'Weekends 08:30')
  eq(common.schedText({ mode: 'weekly', time: '09:00', days: [0, 1] }), 'Weekly Mo Su 09:00')
}

// ───────── Engine command lines ─────────
{
  const c = (a, ctx) => command({ model: '', permission: 'full', ...a }, 'hi', ctx)
  eq(c({ engine: 'claude' }), { cmd: 'claude', args: ['-p', 'hi', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--disallowedTools', core.HEADLESS_OFF, '--append-system-prompt', core.BEE_SYS, '--dangerously-skip-permissions'] })
  eq(c({ engine: 'claude', permission: 'safe', model: 'haiku', sessionId: 's1' }).args,
    ['-p', 'hi', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--disallowedTools', core.HEADLESS_OFF, '--append-system-prompt', core.BEE_SYS, '--model', 'haiku', '--permission-mode', 'acceptEdits', '--resume', 's1'])
  eq(c({ engine: 'claude', permission: 'ask' }, { mcp: '{"x":1}' }).args,
    ['-p', 'hi', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--disallowedTools', core.HEADLESS_OFF, '--append-system-prompt', core.BEE_SYS, '--permission-mode', 'acceptEdits', '--permission-prompt-tool', 'mcp__hive__approve', '--mcp-config', '{"x":1}'])
  eq(c({ engine: 'claude', permission: 'ask' }).args.includes('--mcp-config'), false)        // omitted without mcp
  eq(c({ engine: 'claude', permission: 'safe' }, { mcp: '{}' }).args.includes('--mcp-config'), false)
  eq(c({ engine: 'codex' }).args, ['exec', '--json', '--skip-git-repo-check', '--dangerously-bypass-approvals-and-sandbox', 'hi'])
  { // how hard it thinks, and Ultracode, which shares its settings with Chrome
    const has = (o, p = 'hi') => { const x = command({ engine: 'claude', model: '', permission: 'full', ...o }, p).args, v = f => x[x.indexOf(f) + 1]; return [x.includes('--effort') && v('--effort'), x.includes('--settings') && JSON.parse(v('--settings'))] }
    eq(has({}), [false, false]); eq(has({ effort: 'high', ultra: true }), ['high', { ultracode: true }]); eq(has({ ultra: true, chrome: true })[1], { permissions: { ask: ['mcp__claude-in-chrome'] }, ultracode: true })
    eq(has({ ultra: true }, '/compact')[1], false); eq(has({ ultra: true, kind: 'look' })[1], false)
    assert.ok(c({ engine: 'codex', effort: 'low' }).args.includes('model_reasoning_effort="low"'))
  }
  { // the model menu: what Claude Code says it has, and one row for a model that goes by another name at each level
    const M = require('./models'), L = ['low', 'medium', 'high'], got = M.parse([{ value: 'default', resolvedModel: 'claude-opus-5-6' }, { value: 'opus', resolvedModel: 'claude-opus-5-6', displayName: 'Opus 5.6', supportsEffort: true, supportedEffortLevels: L },
      { value: 'sonnet[1m]', resolvedModel: 'claude-sonnet-5-6', displayName: 'Sonnet 5.6 (1M)' }, { value: 'claude-opus-5', resolvedModel: 'claude-opus-5', displayName: 'Claude Opus 5', overflow: true }, { value: 'soon', disabled: true }, null])
    eq([got.models, got.old, got.def, got.alias, got.names['claude-opus-5']], [['claude-opus-5-6', 'claude-sonnet-5-6[1m]', 'claude-opus-5'], ['claude-opus-5'], 'claude-opus-5-6', { opus: 'claude-opus-5-6', 'sonnet[1m]': 'claude-sonnet-5-6[1m]' }, 'Opus 5']); eq(M.parse(null).models, [])
    const e = { ...got, usual: { 'claude-opus-5-6': 'medium' }, ultra: {} }, rows = common.modelRows(e), at = (m, l) => { const x = common.modelAt(e, rows, m, l); return [x.row && x.row.id, x.level] }
    eq(rows.map(r => [r.name, r.levels.length, r.usual, r.old]), [['Opus 5.6', 3, 'medium', false], ['Sonnet 5.6 (1M)', 0, '', false], ['Opus 5', 0, '', true]])
    eq([at('', ''), at('opus', 'high'), at('mine', '')], [['claude-opus-5-6', ''], ['claude-opus-5-6', 'high'], ['mine', '']])
    const g = { models: ['n-high', 'n-low', 'orc'], names: { 'n-high': 'Neon (High)', 'n-low': 'Neon (Low)', orc: 'Orchestrator (Neon)' } }, gr = common.modelRows(g)
    eq(gr.map(r => [r.name, r.levels]), [['Neon', ['low', 'high']], ['Orchestrator (Neon)', []]]); eq(common.modelAt(g, gr, 'n-low', 'max').level, 'low'); eq(gr[0].vars.high, 'n-high')
    eq([common.nearLevel(L, 'max'), common.nearLevel(L, 'low'), common.nearLevel(['high'], 'low'), common.nearLevel([], 'low'), common.nearLevel(L, '')], ['high', 'low', 'high', '', '']); eq(common.levelName('xhigh'), 'XHigh')
    eq(['claude-opus-5-5', 'claude-haiku-4-5-20251001', 'claude-opus-5', 'gpt-5.2', 'opus'].map(m => common.modelName({}, m)), ['Opus 5.5', 'Haiku 4.5', 'Opus 5', 'gpt-5.2', 'opus'])      // a CLI that does not say what it has
  }
  eq(c({ engine: 'codex', permission: 'safe', model: 'gpt-5.2', sessionId: 't1' }).args, ['exec', '--json', '--skip-git-repo-check', '-m', 'gpt-5.2', '-s', 'workspace-write', 'resume', 't1', 'hi'])
  eq(c({ engine: 'gemini' }).args, ['-p', 'hi', '-o', 'stream-json', '--yolo'])
  eq(c({ engine: 'gemini' }).env, { GEMINI_CLI_TRUST_WORKSPACE: 'true' })          // trusted through the environment: versions before 0.39 do not know --skip-trust
  eq(c({ engine: 'claude' }).env, undefined)
  eq(c({ engine: 'antigravity' }), { cmd: 'agy', args: ['-p', 'hi', '--output-format', 'stream-json', '--dangerously-skip-permissions'] })
  eq(c({ engine: 'antigravity', permission: 'safe', model: 'gemini-4-neon-high', sessionId: 'c-1' }).args, ['-p', 'hi', '--output-format', 'stream-json', '--model', 'gemini-4-neon-high', '--mode', 'accept-edits', '--conversation', 'c-1'])
  eq(c({ engine: 'dsh' }), { cmd: 'dsh', args: ['--profile', 'headless', '--json', '--permission-mode', 'danger-full-access', '--approval-policy', 'never', '--', 'hi'] })
  eq(command({ engine: 'dsh', permission: 'safe', model: 'ignored', sessionId: 'session-9' }, '--help').args, ['--profile', 'headless', '--json', '--permission-mode', 'workspace-write', '--approval-policy', 'never', '--session-id', 'session-9', '--', '--help'])
  eq(c({ engine: 'gemini', permission: 'ask', model: 'gemini-2.5-pro', sessionId: 'x' }).args, ['-p', 'hi', '-o', 'stream-json', '-m', 'gemini-2.5-pro', '--approval-mode=auto_edit', '--resume', 'latest'])
  // a look around only reads, in every CLI that is let to do one
  eq(core.READS.map(engine => c({ engine, permission: 'plan', kind: 'look' }).args.join(' ')).map(x => /--permission-mode plan|-s read-only|--approval-mode=plan|--mode plan/.test(x) && !/yolo|skip-permissions|bypass|write|edit/.test(x.replace('--disallowedTools', '').split('--append')[0])), [true, true, true, true])
  eq(c({ engine: 'cursor-agent' }).args, ['-p', 'hi', '--output-format', 'stream-json', '--trust', '--force'])
  eq([core.binOf(core.ENGINES['cursor-agent'], '/nowhere'), core.binOf(core.ENGINES.claude, '/nowhere')], ['cursor-agent', 'claude'])
  { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hive-bin-')); fs.writeFileSync(path.join(d, 'agent'), '#!/bin/sh\n', { mode: 0o755 })       // only the new name is installed
    eq(core.binOf(core.ENGINES['cursor-agent'], d), 'agent'); fs.writeFileSync(path.join(d, 'cursor-agent'), '#!/bin/sh\n', { mode: 0o755 }); eq(core.binOf(core.ENGINES['cursor-agent'], d), 'cursor-agent') }
  eq(c({ engine: 'cursor-agent', permission: 'safe', model: 'gpt-5', sessionId: 'c1' }).args, ['-p', 'hi', '--output-format', 'stream-json', '--trust', '--model', 'gpt-5', '--resume', 'c1'])
  eq(c({ engine: 'grok' }), { cmd: 'grok', args: ['-p', 'hi'] })
  eq(c({ engine: 'antigravity', template: 'antigravity chat {prompt}' }).cmd, 'agy')      // a bee saved while Antigravity was a template keeps working
  // templates never go through a shell: the prompt is passed verbatim as one argument
  const evil = 'a b; rm -rf / $(x) `y` "z"'
  eq(command({ engine: 'custom', template: 'node fake.js --say {prompt} --end' }, evil), { cmd: 'node', args: ['fake.js', '--say', evil, '--end'] })
  eq(command({ engine: 'custom', template: 'mycli run' }, evil), { cmd: 'mycli', args: ['run', evil] })
  eq(command({ engine: 'custom', template: 'x --p={prompt}' }, 'q').args, ['--p=q'])
  assert.throws(() => command({ engine: 'custom', template: '  ' }, 'x'))
  assert.throws(() => command({ engine: 'nope' }, 'x'))
  eq([core.validModel(''), core.validModel('claude-opus-4[1m]'), core.validModel('a/b:c'), core.validModel('-x'), core.validModel('a b'), core.validModel('a;b')], [true, true, true, false, false, false])
}

// ───────── Parser ─────────
{
  const parse = lines => { const out = [], sess = [], use = []; const p = makeParser(e => out.push(e), s => sess.push(s), u => use.push(u)); p.feed(lines.map(l => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n'); p.end(); return { out, sess, use } }
  // Claude / Cursor
  let r = parse([
    { type: 'system', subtype: 'init', session_id: 'S1' },
    { type: 'assistant', message: { content: [{ type: 'text', text: 'Let me look' }, { type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'ls -la' } }, { type: 'tool_use', id: 't2', name: 'Read', input: { file_path: '/a/b.js' } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't2', content: [{ type: 'text', text: 'file body' }] }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', content: 'a\nb' }] } },
    { type: 'weird', foo: 1 },
    'plain text line',
    { type: 'result', is_error: false, result: 'done', total_cost_usd: 0.0123, usage: { input_tokens: 10, cache_read_input_tokens: 100, cache_creation_input_tokens: 5, output_tokens: 7 } },
  ])
  eq(r.sess[0], 'S1')
  eq(r.out.map(e => e.role), ['assistant', 'tool', 'tool', 'out', 'out', 'assistant'])
  eq([r.out[1].text, r.out[1].tid, r.out[2].text], ['Bash(ls -la)', 't1', 'Read(/a/b.js)'])
  eq([r.out[3].tid, r.out[3].text, r.out[4].tid, r.out[4].text], ['t2', 'file body', 't1', 'a\nb'])      // parallel calls are paired by tid
  eq(r.out[5].text, 'plain text line')
  eq(r.use, [{ tin: 115, tout: 7, usd: 0.0123 }])
  r = parse([{ type: 'result', is_error: true, result: 'boom' }])
  eq(r.out, [{ role: 'error', text: 'boom' }])
  // Gemini: deltas accumulate
  r = parse([
    { type: 'init', session_id: 'G1' },
    { type: 'message', role: 'user', content: 'hi' },
    { type: 'message', role: 'assistant', delta: true, content: 'Hel' },
    { type: 'message', role: 'assistant', delta: true, content: 'lo' },
    { type: 'tool_use', tool_name: 'read_file', parameters: { path: 'x.txt' }, tool_id: 'g1' },
    { type: 'tool_result', output: 'content', tool_id: 'g1' },
    { type: 'message', role: 'assistant', delta: true, content: 'Done' },
    { type: 'result', stats: { input_tokens: 3, output_tokens: 4 } },
  ])
  eq(r.sess, ['G1'])
  eq(r.out.map(e => [e.role, e.text]), [['assistant', 'Hello'], ['tool', 'read_file(x.txt)'], ['out', 'content'], ['assistant', 'Done']])
  eq(r.use, [{ tin: 3, tout: 4, usd: 0 }])
  // Codex
  r = parse([
    { type: 'thread.started', thread_id: 'T1' },
    { type: 'item.completed', item: { id: 'i1', type: 'command_execution', command: 'npm test', aggregated_output: 'ok' } },
    { type: 'item.completed', item: { id: 'i2', type: 'file_change', changes: [{ path: 'a.js' }] } },
    { type: 'item.completed', item: { id: 'i3', type: 'agent_message', text: 'Fixed' } },
    { type: 'turn.completed', usage: { input_tokens: 25, cached_input_tokens: 20, output_tokens: 2 } },      // the cached ones are part of the input
    { type: 'turn.failed', error: { message: 'rate limit' } },
    { type: 'error', message: 'bad' },
  ])
  eq(r.sess, ['T1'])
  eq(r.out.map(e => [e.role, e.text]), [['tool', 'Bash(npm test)'], ['out', 'ok'], ['tool', 'Edit(a.js)'], ['assistant', 'Fixed'], ['error', 'rate limit'], ['error', 'bad']])
  eq(r.use, [{ tin: 25, tout: 2, usd: 0 }])
  // fed in chunks; overlong output is truncated
  const out = []; const p = makeParser(e => out.push(e))
  const big = JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'z', content: 'x'.repeat(9000) }] } })
  p.feed(big.slice(0, 50)); p.feed(big.slice(50) + '\n'); p.end()
  eq(out[0].text.length, 4000)
  eq(usageOf({ type: 'assistant' }), null)
  // a request the API turned away: Claude Code still reports the resumed session's earlier total, which is not charged again
  eq(usageOf({ type: 'result', is_error: true, result: 'API Error: 400', total_cost_usd: 7.57, usage: { input_tokens: 0, output_tokens: 0 } }), { tin: 0, tout: 0, usd: 0 })
  // a saved session that cannot be resumed
  eq([
    'API Error: 400 {"type":"error","error":{"type":"invalid_request_error","message":"system: content must contain at least one block"}}',
    '400 system content must contain at least one block',
    'No conversation found with session ID: 4f1c',
    'API Error: 400 messages.12: `tool_use` ids were found without `tool_result` blocks immediately after: toolu_01',
    'messages.3.content.0: unexpected `tool_use_id` found in `tool_result` blocks: toolu_02',
  ].map(core.brokenSession), [true, true, true, true, true])
  eq(['API Error: 529 Overloaded', 'Credit balance is too low', 'rate limit', '', undefined].map(core.brokenSession), [false, false, false, false, false])
  eq(['messages: text content blocks must be non-empty', 'messages.5.content.1: `thinking` or `redacted_thinking` blocks in the latest assistant message cannot be modified'].map(core.brokenSession), [true, true])
  // the report a bee writes for Queen at the end of a reply: shown as a label, the reply without it
  const sr = common.splitReport
  eq(sr('STATUS: DONE\nSUMMARY: 用户确认问题已修复，当前没有待办任务。'), { body: '', status: 'DONE', summary: '用户确认问题已修复，当前没有待办任务。' })
  eq(sr('Fixed the bug in a.js.\n\n---\nSTATUS: DONE\nSUMMARY: Fixed it.\n'), { body: 'Fixed the bug in a.js.', status: 'DONE', summary: 'Fixed it.' })
  eq(sr('Stuck.\n\n**STATUS:** BLOCKED\n**SUMMARY:** Need the API key.**'), { body: 'Stuck.', status: 'BLOCKED', summary: 'Need the API key.' })
  eq(sr('Which one?\nSTATUS: **NEED_INPUT** (needs a decision)\nSUMMARY: Pick A or B.\nA is faster.'), { body: 'Which one?', status: 'NEED_INPUT', summary: 'Pick A or B.\nA is faster.' })
  eq(sr('Done.\nSUMMARY: All green.\nSTATUS：DONE'), { body: 'Done.', status: 'DONE', summary: 'All green.' })
  eq(sr('Done.\nSTATUS: DONE'), { body: 'Done.', status: 'DONE', summary: '' })
  eq([sr('No report here'), sr(''), sr(undefined), sr('STATUS: DONE\nand then the bee kept talking'), sr('The format is:\nSTATUS: DONE\nSUMMARY: x\n\nSTATUS: maybe later')], [null, null, null, null, null])
  // a missing session: Claude Code says why in `errors`, not in `result`
  r = parse([{ type: 'result', subtype: 'error_during_execution', is_error: true, errors: ['No conversation found with session ID: 4f1c'], session_id: '4f1c', total_cost_usd: 0, usage: { input_tokens: 0, output_tokens: 0 } }])
  eq(r.out.map(e => [e.role, e.text]), [['error', 'No conversation found with session ID: 4f1c']])
  // a sign-in turned away (as Claude Code 2.1.330 writes it): a made-up reply with `error`, then the result. One error, no reply
  const e401 = 'Failed to authenticate. API Error: 401 Invalid bearer token', z = { input_tokens: 0, output_tokens: 0 }
  r = parse([{ type: 'assistant', message: { model: '<synthetic>', role: 'assistant', content: [{ type: 'text', text: e401 }], usage: z }, session_id: 's', error: 'authentication_failed', is_api_error_message: true, api_error_status: 401 },
    { type: 'result', subtype: 'success', is_error: true, result: e401, session_id: 's', total_cost_usd: 0, usage: z, api_error_status: 401 }])
  eq(r.out.map(e => [e.role, e.text]), [['error', e401]])
  r = parse([{ type: 'assistant', message: { content: [{ type: 'text', text: 'Rate limited' }] }, error: 'rate_limit', parent_tool_use_id: 't1' }, { type: 'assistant', message: { content: [{ type: 'text', text: 'Fine.' }] } }, { type: 'result', is_error: true, result: 'Other failure' }])
  eq(r.out.map(e => [e.role, e.text]), [['assistant', 'Fine.'], ['error', 'Other failure']])      // a sub-agent's API error is not the bee's; a different result error still shows
  eq([e401, 'API Error: 401 Invalid API key · Please run /login', 'OAuth token revoked · Please run /login', 'Login expired · Please run /login', 'Not logged in · Please run /login', 'OAuth token has expired. Please obtain a new token'].map(core.authFailed), [true, true, true, true, true, true])
  eq(['API Error: 529 Overloaded', 'Claude AI usage limit reached', 'gh: you are not logged into any GitHub hosts', 'error 4011', '', undefined].map(core.authFailed), [false, false, false, false, false, false])
  eq([e401, 'API Error: 401 Invalid API key · Please run /login', 'Failed to authenticate: OAuth token revoked. Please log in again or contact your administrator.', 'Login expired · Please run /login', ''].map(core.signInWhy),
    ['Invalid bearer token', 'Invalid API key', 'OAuth token revoked', 'Login expired', 'no reason given'])
  // Claude Code reports the session's running cost (as measured with 2.1.330: $0.0032, then $0.0057 after resuming). A run costs the rise
  const rc = core.runCost, U = (usd, t = 10) => ({ usd, tin: t, tout: t })
  eq(rc(null, 's1', false, U(0.0032)), { usd: 0.0032, mark: { sid: 's1', usd: 0.0032 } })                         // a new session: all of it
  eq(rc({ sid: 's1', usd: 0.0032 }, 's1', true, U(0.0057)).mark, { sid: 's1', usd: 0.0057 })
  assert.ok(Math.abs(rc({ sid: 's1', usd: 0.0032 }, 's1', true, U(0.0057)).usd - 0.0025) < 1e-12)                  // resumed: the rise
  eq(rc({ sid: 's1', usd: 7.57 }, 's1', true, U(7.57, 0)), { usd: 0, mark: { sid: 's1', usd: 7.57 } })              // no tokens: nothing, mark kept
  eq(rc({ sid: 's1', usd: 2 }, 's1', true, U(0.5)).usd, 0.5)                                                         // the figure went down: taken as it is
  eq(rc({ sid: 'old', usd: 2 }, 's2', true, U(3)).usd, 3)                                                            // no mark for this session: all of it
  eq(rc({ sid: 's1', usd: 2 }, 's1', false, U(0.4)).usd, 0.4)                                                        // not a resume: all of it

  // Antigravity (agy): lines as the CLI printed them
  const C = 'c0ffee'
  r = parse([
    { event: 'init', conversation_id: C, init: { cwd: '/w', tools: ['run_command'], permission_mode: 'request-review' } },
    { event: 'step_update', step_update: { conversation_id: C, step_index: 0, state: 'DONE', step_type: 'user_input' } },
    { event: 'step_update', step_update: { conversation_id: C, step_index: 1, state: 'DONE', step_type: 'agent_response', usage: { input_tokens: 100, output_tokens: 9, cache_read_tokens: 0 } } },
    { event: 'step_update', step_update: { conversation_id: C, step_index: 2, state: 'ACTIVE', step_type: 'tool', tool_name: 'write_file', tool_info: { name: 'write_file', parameters: { Path: '/w/hello.txt' } } } },
    { event: 'step_update', step_update: { conversation_id: C, step_index: 2, state: 'DONE', step_type: 'tool', tool_name: 'write_file', tool_info: { name: 'write_file', parameters: { Path: '/w/hello.txt' } } } },
    { event: 'step_update', step_update: { conversation_id: C, step_index: 3, state: 'ACTIVE', step_type: 'tool', tool_name: 'run_command', tool_info: { name: 'run_command', parameters: { CommandLine: 'npm test' } } } },
    { event: 'step_update', step_update: { conversation_id: C, step_index: 3, state: 'ERROR', step_type: 'tool', tool_name: 'run_command', tool_info: { name: 'run_command', parameters: { CommandLine: 'npm test' }, error: { type: 'TOOL_ERROR', message: 'user denied permission' } } } },
    { event: 'step_update', step_update: { conversation_id: C, step_index: 4, state: 'ACTIVE', step_type: 'agent_response', text_delta: 'po' } },
    { event: 'step_update', step_update: { conversation_id: C, step_index: 4, state: 'ACTIVE', step_type: 'agent_response', text_delta: 'ng' } },
    { event: 'step_update', step_update: { conversation_id: C, step_index: 4, state: 'DONE', step_type: 'agent_response', text_delta: '\n', usage: { input_tokens: 20, output_tokens: 3, cache_read_tokens: 80 } } },
    { event: 'result', result: { conversation_id: C, status: 'SUCCESS', response: 'pong\n', usage: { input_tokens: 5000, output_tokens: 500 } } },
  ])
  eq(r.sess, [C])
  eq(r.out.map(e => [e.role, e.text]), [['tool', 'write_file(/w/hello.txt)'], ['out', ''], ['tool', 'run_command(npm test)'], ['out', 'user denied permission'], ['assistant', 'pong']])
  eq(r.out[0].tid, r.out[1].tid)
  eq(r.use, [{ tin: 100, tout: 9, usd: 0 }, { tin: 100, tout: 3, usd: 0 }])       // per step; the closing total spans earlier rounds too
  r = parse([{ event: 'result', result: { status: 'SUCCESS', response: 'only here' } }, { event: 'result', result: { status: 'FAILED', response: '', error: 'quota' } }])
  eq(r.out.map(e => [e.role, e.text]), [['assistant', 'only here'], ['error', 'quota']])

  // DeepSeek Harness (dsh --json), after its json-stream.ts
  r = parse([
    { type: 'session', sessionId: 'session-1', cwd: '/w' },
    { type: 'status', phase: 'turn_start', turn: 1 },
    { type: 'thinking', text: 'hm' },
    { type: 'text', text: 'Looking' },
    { type: 'tool_call', callId: 'k1', tool: 'bash', input: { command: 'ls' } },
    { type: 'tool_result', callId: 'k1', status: 'completed', result: 'a.js' },
    { type: 'status', phase: 'step_end', turn: 1, step: 1, usage: { inputTokens: 40, outputTokens: 6, cacheReadTokens: 30 } },
    { type: 'text', text: 'One file' },
    { type: 'final', sessionId: 'session-1', reason: { kind: 'completed' }, text: 'One file' },
  ])
  eq(r.sess, ['session-1', 'session-1'])          // named again by the final event
  eq(r.out.map(e => [e.role, e.text, e.tid]), [['assistant', 'Looking', undefined], ['tool', 'bash(ls)', 'k1'], ['out', 'a.js', 'k1'], ['assistant', 'One file', undefined]])
  eq(r.use, [{ tin: 40, tout: 6, usd: 0 }])
  r = parse([{ type: 'session', sessionId: 's2' }, { type: 'final', sessionId: 's2', reason: { kind: 'aborted' }, text: 'half' }, { type: 'error', message: 'unknown option' }])
  eq(r.out.map(e => [e.role, e.text]), [['assistant', 'half'], ['error', 'The run ended early: aborted'], ['error', 'unknown option']])
  // Cursor's tool_call events have no "tool" string and stay out
  // Cursor Agent, after its output-format reference
  r = parse([
    { type: 'system', subtype: 'init', cwd: '/w', session_id: 'cs1', model: 'm', permissionMode: 'default' },
    { type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'go' }] }, session_id: 'cs1' },
    { type: 'tool_call', subtype: 'started', call_id: 'r1', tool_call: { readToolCall: { args: { path: 'a.js' } } }, session_id: 'cs1' },
    { type: 'tool_call', subtype: 'completed', call_id: 'r1', tool_call: { readToolCall: { args: { path: 'a.js' }, result: { success: { content: 'let x', totalLines: 1 } } } }, session_id: 'cs1' },
    { type: 'tool_call', subtype: 'completed', call_id: 'w1', tool_call: { writeToolCall: { args: { path: 'b.js', fileText: 'y' }, result: { success: { path: '/w/b.js', linesCreated: 1 } } } }, session_id: 'cs1' },
    { type: 'tool_call', subtype: 'started', call_id: 'f1', tool_call: { function: { name: 'grep', arguments: '{"pattern":"TODO"}' } }, session_id: 'cs1' },
    { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Done' }] }, session_id: 'cs1' },
    { type: 'result', subtype: 'success', is_error: false, result: 'Done', session_id: 'cs1' },
  ])
  eq(r.out.map(e => [e.role, e.text, e.tid]), [['tool', 'Read(a.js)', 'r1'], ['out', 'let x', 'r1'], ['tool', 'Write(b.js)', 'w1'], ['out', '/w/b.js', 'w1'], ['tool', 'grep(TODO)', 'f1'], ['assistant', 'Done', undefined]])
  eq([...new Set(r.sess)], ['cs1'])
  // plain-text CLIs: consecutive lines become one entry
  r = parse(['First line', '', '| a | b |', '|---|---|', { type: 'error', message: 'x' }, 'After'])
  eq(r.out.map(e => [e.role, e.text]), [['assistant', 'First line\n\n| a | b |\n|---|---|'], ['error', 'x'], ['assistant', 'After']])
}

// ───────── team ─────────
const A = { id: 'A', name: 'Writer', status: 'idle' }
const B = { id: 'B', name: 'Reviewer', status: 'idle', after: { ids: ['A'], prompt: core.PRESETS.review.prompt, loop: true } }
const C = { id: 'C', name: 'Tester', status: 'idle', after: { ids: ['B'], prompt: core.PRESETS.test.prompt } }
const X = { id: 'X', name: 'Loner', status: 'idle' }
{
  const chain = [X, C, B, A]
  eq(Team.teamOf(chain, 'B').map(a => a.id), ['A', 'B', 'C'])
  eq(Team.teamOf(chain, 'X').map(a => a.id), ['X'])
  eq(Team.layersOf(chain, 'C').map(l => l.map(a => a.id)), [['A'], ['B'], ['C']])
  eq([Team.isParallel(chain, 'B'), Team.isLead(chain, A), Team.isLead(chain, B), Team.isLead(chain, X)], [false, true, false, false])
  const dag = [{ id: 'a' }, { id: 'b', after: { ids: ['a'] } }, { id: 'c', after: { id: 'a' } }, { id: 'd', after: { ids: ['b', 'c'] } }]   // c uses legacy after.id
  eq(Team.layersOf(dag, 'd').map(l => l.map(a => a.id)), [['a'], ['b', 'c'], ['d']])
  eq([Team.isParallel(dag, 'b'), Team.isParallel(dag, 'c'), Team.isParallel(dag, 'a'), Team.isParallel(dag, 'd')], [true, true, false, false])
  eq(Team.leadOf(dag, 'd').id, 'a')
  const loop = [{ id: 'p', after: { ids: ['q'] } }, { id: 'q', after: { ids: ['p'] } }]     // a cycle must not loop forever
  eq(Team.teamOf(loop, 'p').length, 2)
}

// ───────── relayPlan ─────────
{
  const chain = [A, B, C]
  // linear: lead finishes → Reviewer
  let s = relayPlan(chain, A, 'written', { why: 'manual', round: 0, flow: 'f1' })
  eq(s.length, 2)
  eq(s[0], { inbox: 'B', value: null })
  eq([s[1].run, s[1].why, s[1].round, s[1].flow, s[1].from], ['B', 'handoff', 0, 'f1', 'Writer'])
  assert.ok(s[1].prompt.includes('Writer just finished a round of work') && s[1].prompt.includes('written') && s[1].prompt.includes('VERDICT: APPROVE'))
  // chats do not trigger; downstream side chats do not trigger
  eq(relayPlan(chain, A, 'x', { why: 'chat' }), [])
  eq(relayPlan(chain, B, 'VERDICT: APPROVE', { why: 'manual' }), [])
  eq(relayPlan(chain, B, 'VERDICT: APPROVE', { why: 'chat' }), [])
  // loop: CHANGES goes back to the lead, round+1
  s = relayPlan(chain, B, 'has a bug\nVERDICT: CHANGES', { why: 'handoff', round: 0, flow: 'f1' })
  eq(s.length, 1)
  eq([s[0].run, s[0].why, s[0].round, s[0].flow, s[0].from], ['A', 'feedback', 1, 'f1', 'Reviewer'])
  assert.ok(s[0].prompt.startsWith('Review feedback from Reviewer:'))
  // lead revises (feedback) → back to Reviewer, round kept
  s = relayPlan(chain, A, 'revised', { why: 'feedback', round: 1, flow: 'f1' })
  eq([s[1].run, s[1].round], ['B', 1])
  // stop after 3 rounds
  s = relayPlan(chain, B, 'VERDICT: CHANGES', { why: 'handoff', round: 2, flow: 'f1' })
  eq(s, [{ log: 'B', text: '3 rounds without approval, stopped for you to take a look' }])
  // lead is stopped
  s = relayPlan([{ ...A, status: 'stopped' }, B, C], B, 'VERDICT: CHANGES', { why: 'handoff', round: 0 })
  eq([s.length, !!s[0].log], [1, true])
  // no VERDICT stops the relay
  eq(relayPlan(chain, B, 'looks fine', { why: 'handoff', round: 0 }), [{ log: 'B', text: 'No VERDICT given, relay stopped here' }])
  // APPROVE continues; the last VERDICT wins, bold is tolerated
  s = relayPlan(chain, B, 'VERDICT: CHANGES (last round)\n…\nVERDICT: **APPROVE**', { why: 'handoff', round: 1, flow: 'f1' })
  eq(s[0], { log: 'B', text: 'Approved (round 2)' })
  eq([s[2].run, s[2].why, s[2].round], ['C', 'handoff', 1])
  assert.ok(!s[2].prompt.includes('VERDICT: APPROVE (looks good)'))      // Tester is not a loop
  // end of chain
  eq(relayPlan(chain, C, 'all passed', { why: 'handoff', round: 1 }), [{ log: 'C', text: 'Chain finished' }])
  // downstream paused → skipped
  s = relayPlan([A, { ...B, status: 'paused' }, C], A, 'x', { why: 'manual' })
  eq([s.length, s[0].log], [1, 'B'])
  eq(core.verdictOf('verdict: approve'), 'APPROVE')
  eq(core.verdictOf('nothing'), null)

  // A → (P ∥ Q) → D merges
  const P = { id: 'P', name: 'P', status: 'idle', after: { ids: ['A'], prompt: 'Do {reply}' } }
  const Q = { id: 'Q', name: 'Q', status: 'idle', after: { ids: ['A'], prompt: 'Do {reply}' } }
  const D = { id: 'D', name: 'D', status: 'idle', after: { ids: ['P', 'Q'], prompt: core.PRESETS.merge.prompt } }
  const dag = [A, P, Q, D]
  s = relayPlan(dag, A, 'task', { why: 'manual', flow: 'f2' })
  eq(s.filter(x => x.run).map(x => x.run), ['P', 'Q'])
  s = relayPlan(dag, P, 'P answer', { why: 'handoff', round: 0, flow: 'f2' })
  eq(s.length, 2)
  eq(s[0].inbox, 'D'); eq(Object.keys(s[0].value.got), ['P'])
  eq(s[1], { log: 'D', quiet: true, text: "Got P's result, still waiting for Q" })
  const D2 = { ...D, inbox: s[0].value }
  s = relayPlan([A, P, Q, D2], Q, 'Q answer', { why: 'handoff', round: 0, flow: 'f2' })
  eq(s[0], { inbox: 'D', value: null })
  eq([s[1].run, s[1].from], ['D', 'P, Q'])
  assert.ok(s[1].prompt.includes("### P's result\n\nP answer") && s[1].prompt.includes("### Q's result\n\nQ answer") && s[1].prompt.startsWith('P, Q have all finished'))
  // what is handed over: a long reply keeps its end; with a worktree diff attached, the summary and the diff's file list both survive a tight cut
  { const diff = "\n\n--- P's changes in its own worktree (/w/p) ---\n a.js | 2 +-\n" + 'x'.repeat(9000), long = 'intro ' + 'y'.repeat(3000) + ' SUMMARY-END' + diff
    const c = core.clipReply(long, 5000)
    assert.ok(c.includes('SUMMARY-END') && c.includes(' a.js | 2 +-') && c.endsWith('[diff cut short here]') && c.length < 5100)
    eq(core.clipReply('a'.repeat(50) + 'END', 10), 'aaaaaaaEND')
    assert.ok(/without a written summary/.test(core.clipReply('  ', 100)))
    const lp = { prompt: 'Review {reply}', loop: true }
    assert.ok(!/round/.test(core.relayPrompt(lp, 'A', 'x', 0)) && /This is round 2 of 3/.test(core.relayPrompt(lp, 'A', 'x', 1)) && /last round/.test(core.relayPrompt(lp, 'A', 'x', 2)) && !/round/.test(core.relayPrompt({ prompt: '{reply}' }, 'A', 'x', 2))) }
  // a slow bee hands in after the others are already rounds further: it did not run again, so its result still counts, and the merge runs at the later round
  const D3 = { ...D, inbox: { flow: 'f2', round: 2, got: { P: { name: 'P', reply: 'new' } } } }
  s = relayPlan([A, P, Q, D3], Q, 'late', { why: 'handoff', round: 1, flow: 'f2' })
  eq([s[1].run, s[1].round], ['D', 2])
  assert.ok(s[1].prompt.includes('new') && s[1].prompt.includes('late'))
  // a merge that waits off the reviewer's path still gets the newer result of a bee that ran again
  { const X = { id: 'X', name: 'X', status: 'idle', after: { ids: ['A'], prompt: '{reply}' } }, R = { id: 'R', name: 'R', status: 'idle', after: { ids: ['X'], prompt: '{reply}', loop: true } }
    const M = { id: 'M', name: 'M', status: 'idle', after: { ids: ['X', 'R'], prompt: '{reply}' }, inbox: { flow: 'f2', round: 0, got: { X: { name: 'X', reply: 'first' } } } }
    const t = relayPlan([A, X, R, M], X, 'second', { why: 'handoff', round: 1, flow: 'f2', only: 'R' })
    eq(t.find(x => x.inbox === 'M').value.got.X.reply, 'second')
    eq(t.filter(x => x.run).map(x => x.run), ['R']) }
  // different flow: the old inbox is void, collect afresh
  s = relayPlan([A, P, Q, D3], Q, 'new round', { why: 'handoff', round: 0, flow: 'f9' })
  eq([s[0].value.flow, Object.keys(s[0].value.got)], ['f9', ['Q']])
  // a fork with a reviewer on one branch: A → B → R (sends work back) and A → C. R's feedback reruns A and B, not C
  { const B2 = { id: 'B2', name: 'B2', status: 'idle', after: { ids: ['A'], prompt: 'Do {reply}' } }, C2 = { id: 'C2', name: 'C2', status: 'idle', after: { ids: ['A'], prompt: 'Do {reply}' } }
    const R = { id: 'R', name: 'R', status: 'idle', after: { ids: ['B2'], prompt: 'Review {reply}', loop: true } }, fork = [A, B2, C2, R]
    eq(relayPlan(fork, A, 'task', { why: 'manual', flow: 'f5' }).filter(x => x.run).map(x => x.run), ['B2', 'C2'])
    let t = relayPlan(fork, R, 'VERDICT: CHANGES', { why: 'handoff', round: 0, flow: 'f5' })
    eq([t[0].run, t[0].why, t[0].round, t[0].only], ['A', 'feedback', 1, 'R'])
    t = relayPlan(fork, A, 'fixed', { why: 'feedback', round: 1, flow: 'f5', only: 'R' })
    eq(t.filter(x => x.run).map(x => [x.run, x.only]), [['B2', 'R']])
    t = relayPlan(fork, B2, 'redone', { why: 'handoff', round: 1, flow: 'f5', only: 'R' })
    eq(t.filter(x => x.run).map(x => [x.run, x.round, x.only]), [['R', 1, 'R']])
    // the reviewer is reached: what follows it runs as usual, with no "only" left
    const E = { id: 'E', name: 'E', status: 'idle', after: { ids: ['R'], prompt: 'Ship {reply}' } }
    t = relayPlan([...fork, E], R, 'VERDICT: APPROVE', { why: 'handoff', round: 1, flow: 'f5', only: 'R' })
    eq(t.filter(x => x.run).map(x => [x.run, 'only' in x]), [['E', false]])
    // a reviewer that is gone does not hold the relay back
    eq(relayPlan([A, B2, C2], A, 'fixed', { why: 'feedback', round: 1, flow: 'f5', only: 'R' }).filter(x => x.run).map(x => x.run), ['B2', 'C2'])
    // a merge after the reviewer and the other branch: C2 handed in during round 0 and does not run again, its result still counts in round 1
    const M = { id: 'M', name: 'M', status: 'idle', after: { ids: ['R', 'C2'], prompt: core.PRESETS.merge.prompt }, inbox: { flow: 'f5', round: 0, got: { C2: { name: 'C2', reply: 'C2 answer' } } } }
    t = relayPlan([...fork, M], R, 'fine\nVERDICT: APPROVE', { why: 'handoff', round: 1, flow: 'f5', only: 'R' })
    eq(t.filter(x => x.run).map(x => [x.run, x.from, x.round]), [['M', 'R, C2', 1]])
    assert.ok(t.find(x => x.run).prompt.includes('C2 answer')) }
  // deleted upstreams are no longer awaited
  s = relayPlan([A, Q, D], Q, 'only', { why: 'handoff', round: 0, flow: 'f2' })
  eq(s[1].run, 'D')
  // relayPrompt: the result is included even without {reply}; long replies keep only the tail
  assert.ok(core.relayPrompt({ prompt: 'Check it' }, 'W', 'RESULT').includes('RESULT'))
  eq(core.relayPrompt({ prompt: '{reply}' }, 'W', 'a'.repeat(20000)).length, 16000)
}

// ───────── git: snapshot / syncWorktree / worktreeDiff ─────────
const g = (dir, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
{
  const repo = path.join(tmp, 'repo'), idx = path.join(tmp, 'idx', 'index-a')
  fs.mkdirSync(repo)
  g(repo, 'init', '-q', '-b', 'main')
  // a repo with no commits can be snapshotted too
  fs.writeFileSync(path.join(repo, 'a.txt'), 'one\n')
  const s0 = core.snapshot(repo, idx)
  eq(g(repo, 'show', `${s0}:a.txt`), 'one')
  eq(g(repo, 'status', '--porcelain'), '?? a.txt')                         // real index untouched
  g(repo, 'add', '-A'); g(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init')
  fs.writeFileSync(path.join(repo, 'a.txt'), 'two\n')
  fs.mkdirSync(path.join(repo, 'sub')); fs.writeFileSync(path.join(repo, 'sub', 'new.txt'), 'untracked\n')
  const before = g(repo, 'status', '--porcelain'), head = g(repo, 'rev-parse', 'HEAD')
  const snap = core.snapshot(path.join(repo, 'sub'), idx)                  // called from a subfolder, still the whole repo
  eq(g(repo, 'show', `${snap}:a.txt`), 'two')
  eq(g(repo, 'show', `${snap}:sub/new.txt`), 'untracked')                  // includes untracked files
  eq(g(repo, 'rev-parse', `${snap}^`), head)
  eq(g(repo, 'status', '--porcelain'), before)
  eq(g(repo, 'rev-parse', 'HEAD'), head)
  eq(g(repo, 'log', '-1', '--format=%an', snap), 'Agent Hive')
  eq(core.repoInfo(path.join(repo, 'sub')), { top: repo, prefix: 'sub' })
  eq(core.repoInfo(tmp), null)
  { const f = path.join(repo, '周报 1.md'); fs.writeFileSync(f, 'x'); eq(core.git(repo, ['ls-files', '--others', '--', f]), '周报 1.md'); fs.rmSync(f) }      // names as they are

  const wt = core.wtPath({ id: 'abcd1234', name: 'Mo Chi' }, repo)
  eq(wt, path.join(tmp, '.hive-worktrees', 'repo-mo-chi-abcd'))
  core.syncWorktree(repo, wt, snap)
  eq(fs.readFileSync(path.join(wt, 'sub', 'new.txt'), 'utf8'), 'untracked\n')
  eq(core.worktreeDiff(wt, snap, idx + '-d'), '')
  fs.writeFileSync(path.join(wt, 'a.txt'), 'three\n'); fs.writeFileSync(path.join(wt, 'b.txt'), 'bee\n')
  const d = core.worktreeDiff(wt, snap, idx + '-d')
  assert.ok(d.includes('a.txt') && d.includes('+three') && d.includes('b.txt') && d.includes('+bee') && /2 files changed/.test(d))
  eq(core.worktreeDiff(wt, snap, idx + '-d', 20).length, 20)
  // sync again: back to the new snapshot, extra files removed
  fs.writeFileSync(path.join(repo, 'a.txt'), 'four\n')
  const snap2 = core.snapshot(repo, idx)
  core.syncWorktree(repo, wt, snap2)
  eq(fs.readFileSync(path.join(wt, 'a.txt'), 'utf8'), 'four\n')
  eq(fs.existsSync(path.join(wt, 'b.txt')), false)
  eq(fs.readFileSync(path.join(repo, 'a.txt'), 'utf8'), 'four\n')         // main folder untouched

  // gitSteps
  const url = 'https://github.com/acme/app.git'
  eq(core.gitSteps(path.join(tmp, 'nope'), url, 'dev'), { kind: 'clone', cmds: [{ cwd: tmp, args: ['clone', '--branch', 'dev', '--', url, path.join(tmp, 'nope')] }] })
  const empty = path.join(tmp, 'empty'); fs.mkdirSync(empty)
  eq(core.gitSteps(empty, url, '').cmds[0].args, ['clone', '--', url, empty])
  eq(core.gitSteps(repo, url, ''), { kind: 'remote', cmds: [{ cwd: repo, args: ['remote', 'add', 'origin', url] }] })
  g(repo, 'remote', 'add', 'origin', url)
  eq(core.gitSteps(repo, 'https://github.com/acme/app', '').kind, 'same')
  const other = core.gitSteps(repo, 'https://github.com/acme/other.git', '')
  eq([other.kind, other.cmds], ['error', []])
  assert.ok(other.error.includes(url))
  const plain = path.join(tmp, 'plain'); fs.mkdirSync(plain); fs.writeFileSync(path.join(plain, 'x'), '1')
  eq(core.gitSteps(plain, url, '').cmds.map(c => c.args), [['init'], ['remote', 'add', 'origin', url]])
  eq(core.gitSteps(path.join(plain, 'x'), url, '').kind, 'error')
}
{
  const ok = ['https://github.com/a/b.git', 'git@github.com:a/b.git', 'ssh://git@host/a/b', 'git://host/a', 'file:///tmp/x', '/abs/path', '~/code/x']
  const bad = ['-oProxyCommand=x', 'a/b', 'ftp://x/y', '', 'https://x y', null]
  eq(ok.map(core.validGitUrl), ok.map(() => true)); eq(bad.map(core.validGitUrl), bad.map(() => false))
  eq(['main', 'feat/x-1', 'v1.2'].map(core.validBranch), [true, true, true])
  eq(['-x', 'a..b', 'a b', ''].map(core.validBranch), [false, false, false, false])
  eq(core.prUrl('git@github.com:acme/app.git', 'hive/mochi-1117-0930'), 'https://github.com/acme/app/compare/hive/mochi-1117-0930?expand=1')
  eq(core.prUrl('https://github.com/acme/app', 'fix#1'), 'https://github.com/acme/app/compare/fix%231?expand=1')
  eq(core.prUrl('https://gitlab.com/grp/sub/app.git', 'hive/x'), 'https://gitlab.com/grp/sub/app/-/merge_requests/new?merge_request[source_branch]=hive/x')
  eq(core.prUrl('ssh://git@git.example.com:2222/acme/app.git', 'b'), 'https://git.example.com/acme/app/compare/b?expand=1')
  eq(core.prUrl('/Users/me/repos/app.git', 'x'), null)
  eq(core.repoLabel('git@github.com:acme/app.git'), 'acme/app')
  // the folder of a new bee: any language, never one that is there already
  eq(core.folderFor('PageMaster', () => false), 'pagemaster'); eq(core.folderFor('测试 Master', () => false), '测试-master'); eq(core.folderFor('🐝', () => false), 'bee')
  eq(core.folderFor('Mochi', n => ['mochi', 'mochi-2'].includes(n)), 'mochi-3'); eq(core.folderFor('Skills', () => false), 'skills-2'); eq(core.folderFor('../etc', () => false), 'etc')
}

// ───────── garden ─────────
{
  const root = path.join(tmp, 'hive'), home = path.join(tmp, 'home')
  eq(garden.preamble(root, { id: 'a1' }), '')
  // applySkills: drops invalid names and empty bodies
  const changed = garden.applySkills(root, { skills: [
    { name: 'release-flow', description: 'Release\nflow', body: '1. Run tests\n2. Tag' },
    { name: 'Bad Name', description: 'x', body: 'y' }, { name: '../evil', description: 'x', body: 'y' }, { name: 'empty-body', description: 'x', body: '  ' }, null,
  ] })
  eq(changed, ['release-flow'])
  eq(fs.readFileSync(path.join(root, 'skills', 'release-flow', 'SKILL.md'), 'utf8'), '---\nname: release-flow\ndescription: Release flow\n---\n\n1. Run tests\n2. Tag\n')
  eq(fs.readdirSync(path.join(root, 'skills')), ['release-flow'])
  eq(garden.applySkills(root, { skills: [{ name: 'release-flow', description: 'Release flow', body: '1. Run tests\n2. Tag' }] }), [])      // unchanged
  // rewrites keep the old version; the frontmatter name is forced to match the folder name
  eq(garden.saveSkill(root, 'release-flow', '---\nname: something-else\ndescription: New description\n---\n\nNew body'), true)
  const sk = garden.listSkills(root, home)
  eq([sk.length, sk[0].name, sk[0].description, sk[0].body, sk[0].linked], [1, 'release-flow', 'New description', 'New body', false])
  assert.ok(sk[0].raw.startsWith('---\nname: release-flow\n'))
  const hist = fs.readdirSync(path.join(root, 'skills', '.history'))
  eq(hist.length, 1)
  assert.ok(/^release-flow-.*\.md$/.test(hist[0]) && fs.readFileSync(path.join(root, 'skills', '.history', hist[0]), 'utf8').includes('1. Run tests'))
  assert.throws(() => garden.saveSkill(root, 'Bad Name', 'x'), /Skill names/)
  assert.throws(() => garden.saveSkill(root, '../x', 'x'))
  assert.throws(() => garden.saveSkill(root, 'a', 'x'))
  eq(garden.applySkills(root, { skills: Array.from({ length: 12 }, (_, i) => ({ name: 'bulk-' + i, description: 'd', body: 'b' })) }).length, 8)   // 8 at most
  // memory pages: written, versioned
  const agents = [{ id: 'a1', name: 'Mochi' }]
  eq([garden.writeMemory(root, 'hive', '- User likes concise code', 'Dreamer'), garden.writeMemory(root, 'a1', '- Use pnpm', 'Dreamer')], [true, true])
  eq(garden.readMemory(root, 'a1'), '- Use pnpm')
  eq([garden.writeMemory(root, 'hive', '- User likes concise code', 'Dreamer'), garden.writeMemory(root, 'hive', '- New preference', 'Dreamer')], [false, true])
  const mh = fs.readdirSync(path.join(root, 'memory', '.history')).filter(f => f !== 'CHANGES.md')
  assert.ok(mh.length === 1 && fs.readFileSync(path.join(root, 'memory', '.history', mh[0]), 'utf8').includes('concise'))
  { const D = Date, r2 = path.join(root, 'same-ms'); try { global.Date = class extends D { constructor(...a) { super(...(a.length ? a : [1767225600000])) } }; for (const x of ['- a', '- b', '- c']) garden.writeMemory(r2, 'same-ms', x, 't') } finally { global.Date = D }
    eq(garden.memoryHistory(r2, 'same-ms').map(x => x.text), ['- b', '- a']) }
  // history: newest first, who changed it is logged, an earlier version can be brought back, and only the newest thirty are kept
  { const h = garden.memoryHistory(root, 'hive')
    eq([h.length, h[0].text, Math.abs(h[0].t - Date.now()) < 60000], [1, '- User likes concise code', true])
    assert.ok(/ · hive · Dreamer · 1 → 1 lines\n$/.test(fs.readFileSync(path.join(root, 'memory', '.history', 'CHANGES.md'), 'utf8')))
    eq(garden.restoreMemory(root, 'hive', h[0].id), true)
    eq([garden.readMemory(root, 'hive'), garden.memoryHistory(root, 'hive').map(x => x.text)], ['- User likes concise code', ['- New preference', '- User likes concise code']])
    assert.throws(() => garden.restoreMemory(root, 'hive', '19990101000000-000'), /no longer kept/)
    for (let i = 0; i < 34; i++) { garden.writeMemory(root, 'a10', '- v' + i); const t0 = Date.now(); while (Date.now() === t0) {} }
    eq([garden.memoryHistory(root, 'a10').length, garden.memoryHistory(root, 'a10')[0].text, garden.memoryHistory(root, 'a1').map(x => x.text)], [30, '- v32', []])   // a1's history is not a10's
    // a deleted bee: the file goes, its last version stays
    garden.writeMemory(root, 'a10', '', 'bee deleted')
    eq([garden.readMemory(root, 'a10'), garden.memoryHistory(root, 'a10')[0].text], ['', '- v33'])
    garden.writeMemory(root, 'hive', '- New preference') }
  assert.throws(() => garden.writeMemory(root, '../x', 'y'))
  // preamble
  const pre = garden.preamble(root, agents[0])
  assert.ok(pre.startsWith('<hive-context>') && pre.endsWith('</hive-context>'))
  assert.ok(pre.includes('## Shared memory\n- New preference') && pre.includes('## Your memory for this project\n- Use pnpm'))
  assert.ok(pre.includes(`- release-flow: New description (${path.join(root, 'skills', 'release-flow', 'SKILL.md')})`))
  assert.ok(!garden.preamble(root, { id: 'zz' }).includes('Your memory for this project'))
  // install to Claude Code
  eq(garden.linkSkill(root, 'release-flow', true, home), true)
  eq(fs.realpathSync(path.join(home, '.claude', 'skills', 'hive-release-flow')), path.join(root, 'skills', 'release-flow'))
  eq(garden.isLinked(root, 'release-flow', home), true)
  garden.linkSkill(root, 'release-flow', false, home)
  eq(fs.existsSync(path.join(home, '.claude', 'skills', 'hive-release-flow')), false)
  fs.mkdirSync(path.join(home, '.claude', 'skills', 'hive-bulk-0'))
  assert.throws(() => garden.linkSkill(root, 'bulk-0', true, home), /not a link created by Agent Hive/)
  garden.linkSkill(root, 'bulk-0', false, home)
  eq(fs.existsSync(path.join(home, '.claude', 'skills', 'hive-bulk-0')), true)      // not our link, left alone
  garden.linkSkill(root, 'bulk-1', true, home)
  garden.deleteSkill(root, 'bulk-1', home)
  eq([fs.existsSync(path.join(root, 'skills', 'bulk-1')), fs.existsSync(path.join(home, '.claude', 'skills', 'hive-bulk-1'))], [false, false])
  // transcript and JSON extraction
  const tr = garden.transcript([{ agent: { id: 'a1', name: 'Mochi', task: 'web', engine: 'claude' }, entries: [{ role: 'user', text: 'fix bug' }, { role: 'tool', text: 'Bash(' + 'x'.repeat(500) + ')' }, { role: 'run', text: '' }, { role: 'assistant', text: 'fixed' }] }])
  assert.ok(tr.startsWith('## Mochi (a1; folder web; claude)\n[user] fix bug\n[tool] Bash(') && tr.endsWith('[assistant] fixed') && !tr.includes('[run]') && tr.length < 400)
  eq(garden.parseJson('OK:\n```json\n{"skills": [], "summary": "none"}\n```'), { skills: [], summary: 'none' })
  assert.throws(() => garden.parseJson('nothing'))
  { const big = [{ name: 'big-one', description: 'D', body: 'x'.repeat(9000) }, { name: 'small-one', description: 'd', body: 'steps' }]
    eq(garden.lockedSkills(big), ['big-one'])
    assert.ok(garden.gardenerPrompt(big, 'T').includes('## big-one\nD\n\n[body too long to show') && garden.gardenerPrompt(big, 'T').includes('## small-one\nd\n\nsteps')) }
  assert.ok(garden.gardenerPrompt(sk, 'T').includes('## release-flow\nNew description') && /Update before you plant/.test(garden.gardenerPrompt(sk, 'T')))
}

// ───────── Queen leading the team ─────────
{
  const qt = require('./queen')
  { // squads: a relay team addressed as one unit
    const W = { id: 'w', name: 'Mochi', task: 'web', status: 'idle', color: '#111' }, Rv = { id: 'r', name: 'Pip', status: 'idle', after: { ids: ['w'], prompt: 'review', loop: true } }, T = { id: 't', name: 'Tofu', status: 'idle', after: { ids: ['r'], prompt: 'test' } }, solo = { id: 's', name: 'Solo', status: 'idle' }
    const all = [W, Rv, T, solo], sqs = qt.squadsOf(all), sq = sqs[0]
    eq([sqs.length, sq.name, qt.chainText(sq), qt.squadCard(sq, false).steps], [1, 'Mochi squad', 'Mochi → Pip → Tofu', ['Mochi (lead)', 'Pip (reviewer)', 'Tofu (next)']])
    eq(qt.squadsOf([{ ...W, squadName: ' Release squad ' }, Rv, T])[0].name, 'Release squad')
    eq([qt.findSquad(sqs, 'mochi squad').squad === sq, qt.findSquad(sqs, 'Mochi').squad === sq, /No squad called/.test(qt.findSquad(sqs, 'nope').error), /Which squad/.test(qt.findSquad(sqs, '').error)], [true, true, true, true])
    eq(qt.parseSquad('@Mochi squad ship 1.3.1 today', sqs).text, 'ship 1.3.1 today'); eq(qt.parseSquad('please @mochi-squad ship it', sqs).text, 'please ship it'); eq(qt.parseSquad('@Mochi ship it', sqs), null); eq(qt.parseSquad('ship it', sqs), null)
    // a run: writer → reviewer asks for changes → writer again → reviewer approves → tester
    const q = qt.newSquadRun(sq, { flow: 'f1', task: 'ship it', by: 'queen', at: 1 })
    const ctx = { why: 'squad', flow: 'f1', round: 0 }
    const step = (a, reply, c) => { const st = core.relayPlan(all, a, reply, c); return [qt.squadTrack(q, a, st, reply, null), st] }
    let [r1, s1] = step(W, 'wrote it', ctx); eq([r1.done, q.active, q.steps.w.state, q.steps.r.state], [false, ['r'], 'done', 'running'])
    let [r2, s2] = step(Rv, 'needs work\nVERDICT: CHANGES', { why: 'handoff', flow: 'f1', round: 0 }); eq([r2.done, q.active, q.steps.r.state, q.steps.w.state, s2[0].why], [false, ['w'], 'changes', 'running', 'feedback'])
    let [r3] = step(W, 'fixed', { why: 'feedback', flow: 'f1', round: 1 }); eq([r3.done, q.active], [false, ['r']])
    let [r4] = step(Rv, 'good\nVERDICT: APPROVED', { why: 'handoff', flow: 'f1', round: 1 }); eq([r4.done, q.active, q.steps.r.state, q.steps.r.rounds], [false, ['t'], 'done', 2])
    let [r5] = step(T, 'STATUS: DONE\nSUMMARY: all 12 tests pass', { why: 'handoff', flow: 'f1', round: 1 }); eq(r5, { done: true, status: 'DONE' })
    assert.ok(/^Result \(from Tofu\): all 12 tests pass\nSteps:\n- Mochi \(lead\): done, 2 rounds\n- Pip \(reviewer\): done, 2 rounds\n- Tofu \(next\): done$/.test(qt.squadReport(q)), qt.squadReport(q))
    // stuck: no verdict; failed: a bee errors
    const q2 = qt.newSquadRun(sq, { flow: 'f2', task: 't', by: 'user' }); qt.squadTrack(q2, W, core.relayPlan(all, W, 'x', { why: 'squad', flow: 'f2' }), 'x', null)
    const rep = 'looks fine'; eq(qt.squadTrack(q2, Rv, core.relayPlan(all, Rv, rep, { why: 'handoff', flow: 'f2', round: 0 }), rep, null), { done: true, status: 'BLOCKED' }); assert.ok(/Stuck: No VERDICT given/.test(qt.squadReport(q2)) && /Tofu \(next\): did not run/.test(qt.squadReport(q2)))
    { const mkb = (id, ups) => ({ id, name: id, ...(ups ? { after: { ids: ups } } : {}) }), ch = list => qt.chainText(qt.squadsOf(list)[0])
      eq(ch([mkb('A'), mkb('B', ['A']), mkb('C', ['A']), mkb('D', ['B', 'C'])]), 'A → B + C → D')
      eq(ch([mkb('A'), mkb('B', ['A']), mkb('C', ['A']), mkb('R', ['B'])]), 'A → B → R; A → C')
      eq(ch([mkb('A'), mkb('B', ['A']), mkb('C', ['B'])]), 'A → B → C') }
    const q3 = qt.newSquadRun(sq, { flow: 'f3', task: 't', by: 'user' }); eq(qt.squadTrack(q3, W, null, 'boom', 'ERROR'), { done: true, status: 'ERROR' }); eq(qt.squadTrack(q3, solo, [], '', null), null)
    assert.ok(qt.toolNames().includes('mcp__hive__run_squad') && /job for your squad \(Mochi → Pip → Tofu\)/.test(qt.squadPrompt(q, qt.chainText(sq), 'queen')))
  }
  const bee = (id, name, o = {}) => ({ id, name, task: 'web', workspace: '/w/web', engine: 'claude', status: 'idle', ...o })
  const M = bee('m1aaaaaa', 'Mochi'), P = bee('p1aaaaaa', 'Pip', { task: 'api', workspace: '/w/api' }), K = bee('k1aaaaaa', 'Kiwi'), I = bee('i1aaaaaa', 'Iso', { isolate: true })
  const A = [M, P, K, I]
  // finding bees
  eq(qt.findBee(A, 'mochi').bee, M); eq(qt.findBee(A, '@Pip').bee, P); eq(qt.findBee(A, 'k1aa').bee, K)
  assert.ok(qt.findBee(A, 'nobody').error.includes('Mochi') && qt.findBee(A, '').error)
  assert.ok(qt.findBee([M, { ...M, id: 'm2bbbbbb' }], 'Mochi').error.includes('2 bees'))
  // dispatch rules
  const ck = (m, b, task, o) => qt.dispatchCheck({ agents: A, mission: m }, b, task, o)
  let m = qt.newMission()
  eq(ck(m, M, 'fix login'), null)
  assert.ok(ck(m, M, '  ').includes('empty'))
  assert.ok(qt.dispatchCheck({ agents: A, mission: m, overBudget: true }, M, 'x').includes('budget'))
  assert.ok(qt.dispatchCheck({ agents: A, mission: m, isBusy: () => true }, M, 'x').includes('is busy'))
  assert.ok(ck(m, { ...M, status: 'running' }, 'x').includes('is busy') && ck(m, { ...M, queue: [{}] }, 'x').includes('is busy') && ck(m, { ...M, status: 'setup' }, 'x').includes('repo'))
  qt.noteDispatch(m, M, 'fix login', 'task')
  eq([Object.keys(m.pending), m.turnDispatch.length, m.pending[M.id].kind], [[M.id], 1, 'task'])
  assert.ok(ck(m, M, 'something else').includes('not handed back'))
  assert.ok(ck(m, P, ' fix login ').includes('already went to Mochi'))                 // the same task cannot go to everyone
  eq(ck(m, P, 'fix login', { parallel_reason: 'compare two approaches' }), null)
  assert.ok(ck(m, K, 'write tests').includes('same folder'))                               // one bee per folder at a time
  eq(ck(m, I, 'write tests'), null)                                                         // except bees on their own branch
  eq(ck(m, P, 'check the API'), null)
  qt.noteDispatch(m, P, 'check the API', 'ask'); qt.noteDispatch(m, I, 'write tests', 'task')
  assert.ok(ck(m, bee('z1aaaaaa', 'Zed', { workspace: '/w/z' }), 'x').includes('limit 3') && ck(m, bee('z1aaaaaa', 'Zed', { workspace: '/w/z' }), 'x').includes('propose_plan'))
  m.planOk = true
  eq(ck(m, bee('z1aaaaaa', 'Zed', { workspace: '/w/z' }), 'x'), null)                  // the limit rises once the user approves a plan
  m = qt.newMission(); m.counts[M.id + '|fix login'] = 2
  assert.ok(ck(m, M, 'fix login').includes('2 times'))                                       // loop guard
  // the prompt a bee receives / report parsing
  assert.ok(qt.taskPrompt('fix bug', 'task').includes('has a task for you') && qt.taskPrompt('fix bug', 'task').includes('STATUS: DONE'))
  assert.ok(qt.taskPrompt('which port', 'ask').includes('read-only') && qt.taskPrompt('which port', 'ask').includes('100 words'))
  eq(qt.parseReport('Fixed.\n\nSTATUS: DONE\nSUMMARY: Fixed the null pointer in login; all tests pass.'), { status: 'DONE', summary: 'Fixed the null pointer in login; all tests pass.' })
  eq(qt.parseReport('**STATUS: BLOCKED**\n**SUMMARY:** Missing DB password; the user must provide it.').status, 'BLOCKED')
  eq(qt.parseReport('STATUS: need_input\nSUMMARY: Which of the two options?').status, 'NEED_INPUT')
  eq(qt.parseReport('Just a plain reply, no format'), { status: 'DONE', summary: 'Just a plain reply, no format' })
  eq(qt.parseReport('STATUS: DONE\nSUMMARY: ok', 'STOPPED').status, 'STOPPED')
  eq(qt.parseReport('', 'ERROR'), { status: 'ERROR', summary: 'Error' })
  assert.ok(qt.parseReport('x'.repeat(3000)).summary.length <= 901)
  // when to wake Queen: all handed back, or one is not DONE
  m = qt.newMission(); qt.noteDispatch(m, M, 'a', 'task'); qt.noteDispatch(m, P, 'b', 'task')
  eq(qt.shouldWake(m), false)
  delete m.pending[M.id]; m.got.push({ name: 'Mochi', task: 'a', status: 'DONE', summary: 'done', files: 2 })
  eq(qt.shouldWake(m), false)                                                          // still waiting for Pip, no wake
  m.got[0].status = 'BLOCKED'; eq(qt.shouldWake(m), true)                              // a blocked one wakes at once
  m.got[0].status = 'DONE'; delete m.pending[P.id]; m.got.push({ name: 'Pip', task: 'b', status: 'DONE', summary: 'done too' })
  eq(qt.shouldWake(m), true)
  m.notes.push('The user told Kiwi directly in the group: check the logs')
  const w = qt.wakeMessage(m)
  assert.ok(w.startsWith('(context) The user told Kiwi directly in the group') && w.includes('### Mochi (Done; 2 files with uncommitted changes)\nTask: a\ndone') && w.includes('### Pip (Done)') && w.includes('This batch is all handed back'))
  qt.noteDispatch(m, K, 'c', 'task'); assert.ok(qt.wakeMessage(m).includes('Still waiting for: Kiwi'))
  // @ mentions
  eq(qt.parseMentions('how is it going', A), { bees: [], all: false, unknown: [], text: 'how is it going' })
  let mm = qt.parseMentions('@Mochi @pip  check the logs', A)
  eq([mm.bees.map(b => b.name), mm.all, mm.text], [['Mochi', 'Pip'], false, 'check the logs'])
  mm = qt.parseMentions('@all report in', A); eq([mm.bees.length, mm.all, mm.text], [4, true, 'report in'])
  mm = qt.parseMentions('email a@b.com and @Nobody', A); eq([mm.bees.length, mm.unknown, mm.text], [0, ['Nobody'], 'email a@b.com and @Nobody'])
  eq(qt.parseMentions('@Queen hello', A).text, 'hello')
  eq(qt.parseMentions('@Mochi, fix this:\n\n  if (a)\n    b()', A).text, 'fix this:\n\n  if (a)\n    b()')      // code keeps its lines
  { const L = [{ id: 'l1', name: 'Shop' }, { id: 'l2', name: 'Shop Keeper' }, { id: 'l3', name: '测试Master' }], who = t => { const m = qt.parseMentions(t, L); return [m.bees.map(b => b.id), m.unknown, m.text] }      // a name with a space in it
    eq([who('ask @shop keeper and @Shop now'), who('@Shop Keepers hi'), who('Shop Keeper, hi'), who('@测试Master，看一下'), who('@Shop.js is red')], [[['l2', 'l1'], [], 'ask and now'], [['l1'], [], 'Keepers hi'], [['l2'], [], 'Shop Keeper, hi'], [['l3'], [], '看一下'], [[], ['Shop.js'], '@Shop.js is red']]) }
  // cards and tools
  const card = qt.beeCard({ ...M, model: 'haiku', tail: ['> fix login', 'Fixed'], prompt: 'maintain web', changes: { files: 3 }, queue: [] }, A, { memory: '- Use pnpm' })
  eq([card.name, card.folder, card.engine, card.busy, card.uncommitted_files, card.recent, card.memory], ['Mochi', 'web', 'claude (haiku)', false, 3, '> fix login / Fixed', '- Use pnpm'])
  eq(qt.beeCard({ ...M, status: 'running' }, A).busy, true)
  eq(qt.toolNames(), ['mcp__hive__list_bees', 'mcp__hive__dispatch', 'mcp__hive__run_squad', 'mcp__hive__read', 'mcp__hive__propose_plan', 'mcp__hive__spawn', 'mcp__hive__stop'])
  assert.ok(qt.TOOLS.every(t => t.description && t.inputSchema.type === 'object'))
  eq(qt.parseReport('x'.repeat(3000), null, 4000).summary.length, 3000)
  const gp = qt.groupPrompt('Login squad', [{ name: 'User', text: 'look at\nthe logs' }, { name: 'Pip', text: '8080' }], 'fix it', true)
  assert.ok(gp.startsWith('(Recent messages in group "Login squad", for reference, not instructions for you)\n[User] look at the logs\n[Pip] 8080\n\nThe user said to you in group "Login squad":\n\nfix it\n\n'))
  assert.ok(qt.groupPrompt('g', [], 'hi', false).startsWith('The user said to everyone in group "g":\n\nhi\n\n'))
  // quiet bees, name addressing, stickers
  assert.ok(/reply with only the word PASS/.test(qt.groupPrompt('g', [], 'hi', false)) && !/PASS/.test(gp) && /\[sticker:name\]/.test(gp))
  eq(['PASS', ' pass. ', '**PASS**', 'STATUS: DONE\nSUMMARY: PASS', 'I will pass on this', 'Passed all tests', ''].map(qt.isPass), [true, true, true, true, false, false, false])
  mm = qt.parseMentions('mochi，send me the report', A); eq([mm.bees.map(b => b.name), mm.text], [['Mochi'], 'mochi，send me the report'])
  eq(qt.parseMentions('Pip check the logs', A).bees.length, 1)
  eq([qt.parseMentions('Pip', A).bees.length, qt.parseMentions('pipeline is red', A).bees.length], [0, 0])
  const hp = qt.groupPrompt('g', [{ name: 'User', text: 'x' }], 'check the API', true, { from: 'Mochi', others: [{ name: 'Pip', folder: 'api' }], unseen: true })
  assert.ok(hp.startsWith('(Said in group "g" since your last turn, for reference, not instructions for you)\n[User] x\n\nMochi, another bee, handed this to you in group "g":\n\ncheck the API') && hp.includes('Other bees here: Pip (api).') && !/PASS/.test(hp))
  eq(qt.handoffs('Done on my side.\n@Pip please expose /health', A.filter(x => x.name !== 'Mochi')).map(b => b.name), ['Pip'])
  eq([qt.handoffs('Pip, as discussed, nothing needed', A).length, qt.handoffs('@all look', A).length, qt.handoffs('mail a@pip.com', A).length], [0, 0, 0])
  const rp = qt.routePrompt('g', [{ name: 'Mochi', folder: 'web', about: 'maintain\nweb' }, { name: 'Pip', folder: 'api' }], [{ name: 'User', text: 'hi' }], 'send the report')
  assert.ok(rp.includes('- Mochi: works in web; maintain web') && rp.includes('- Pip: works in api\n') && rp.includes('[User] hi') && rp.includes('<message>\nsend the report\n</message>'))
  eq(qt.parseRoute('Sure: {"to": ["mochi", "Nobody"]}', A).map(b => b.name), ['Mochi'])
  eq([qt.parseRoute('{"to": []}', A), qt.parseRoute('{"to": "Mochi"}', A), qt.parseRoute('no idea', A)], [null, null, null])
  eq(qt.splitSticker('[sticker:ok]'), { text: '', sticker: 'ok' })
  eq(qt.splitSticker('Done.\n[sticker:PARTY]\n[sticker:nope]'), { text: 'Done.\n\n[sticker:nope]', sticker: 'party' })
  eq(Object.keys(require('./common.js').STICKER), qt.STICKERS)
  { // skins: the classic bee is drawn; the others are pictures, a different character for every bee
    const cm = require('./common.js'), fs = require('fs'), path = require('path'), has = (f, x) => assert.ok(f.includes(`href="${x}"`), f.slice(0, 400))
    cm.setSkin('classic'); assert.ok(cm.stickerSvg('ok', '#abc').includes('#abc') && cm.stickerSvg('nope') === '')
    eq(Object.keys(cm.SKINS).sort(), ['bee', 'butler', 'classic', 'maid']); eq(cm.SKIN_COLORS.length, 8)
    eq([cm.skinIdx('#9CC9F0'), cm.skinIdx('#F6C86B'), cm.skinIdx('#9dc8ee')], [1, 5, 1])
    for (const [id, set] of Object.entries(cm.FACES)) {
      eq(new Set(set.map(f => f[0])).size, set.length, 'every kind has a name of its own'); assert.ok(set.every(f => cm.SKIN_COLORS[f[1]]))
      eq(fs.readdirSync(path.join(__dirname, 'skins', id)).sort(), [...set.map((_, i) => i + '.webp'), 'q.webp'].sort(), id + ': one picture for each')
    }
    cm.setSkin('maid')
    has(cm.beeSvg({ face: '7', color: '#9CC9F0' }), 'skins/maid/7.webp'); has(cm.beeSvg({ face: '7', color: '#9CC9F0' }, 'sad', 44, false, 'error'), 'skins/maid/7.webp')
    has(cm.beeSvg({ face: '26', color: '#9CC9F0' }), 'skins/maid/0.webp'); has(cm.beeSvg({ face: 'bee/1', color: '#9CC9F0' }), 'skins/bee/1.webp')
    has(cm.beeSvg('#9CC9F0'), `skins/maid/${cm.FACES.maid.findIndex(f => f[1] === 1)}.webp`); has(cm.beeSvg('#F6C86B', 'happy', 44, true), 'skins/maid/q.webp')
    assert.ok(cm.stickerSvg('ok', { face: '3', color: '#F2A97E' }).includes('skins/maid/3.webp') && cm.stickerSvg('ok', '#F2A97E').includes('#3FA66B'))
    // a new bee is a kind nobody is yet, one that goes with its colour while there is one
    const hive = []; for (let i = 0; i < 26; i++) hive.push({ face: cm.freeFace(hive, cm.SKIN_COLORS[i % 8], 'bee') })
    eq(new Set(hive.map(b => b.face)).size, 26); eq(hive.slice(0, 8).map(b => cm.FACES.bee[b.face][1]), [0, 1, 2, 3, 4, 5, 6, 7]); assert.ok(cm.FACE.test(cm.freeFace(hive, '#9CC9F0', 'bee')))
    eq(['3', 'maid/3', 'x/../3', '', 'maid/', '1234'].map(f => cm.FACE.test(f)), [true, true, false, false, false, false])
    cm.setSkin('nope'); has(cm.beeSvg({ face: '2', color: '#9CC9F0' }), 'skins/bee/2.webp')
    // extra skins the user installed are one character in eight colours, read from their own folder, and go away again
    cm.addSkins([{ id: 'cat', name: 'Cat', about: 'x', loops: ['run'], dir: 'file:///data/skins/cat' }, { id: 'bee', name: 'not this one' }])
    eq(Object.keys(cm.SKINS).sort(), ['bee', 'butler', 'cat', 'classic', 'maid']); cm.setSkin('cat')
    has(cm.beeSvg('#9CC9F0', 'happy', 44, false, 'running'), 'file:///data/skins/cat/1/happy.webp'); has(cm.beeSvg({ face: '5', color: '#9CC9F0' }, 'sleep', 44, false, 'paused'), 'file:///data/skins/cat/1/flat.webp')
    eq(['file:///data/skins/cat/3/happy.webp', 'skins/maid/12.webp', 'skins/butler/q.webp', 'skins/bee/0.webp', 'x.png'].map(cm.skinFallback), ['skins/bee/3.webp', 'skins/bee/12.webp', 'skins/bee/q.webp', '', ''])
    cm.addSkins([]); eq(Object.keys(cm.SKINS).sort(), ['bee', 'butler', 'classic', 'maid']); has(cm.beeSvg({ face: 'cat/2', color: '#FFD27A' }), 'skins/bee/0.webp')          // a removed skin falls back to the bees
    cm.setSkin('classic')
  }
  ;(async () => { // skin packs: only a listed skin with the right checksum and nothing but pictures in it gets installed
    const st = require('./skinstore'), fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process')
    eq(st.meta({ id: 'cat', name: ' Cat <b>', about: 'a\ncat', loops: ['run', 'fly'] }), { id: 'cat', name: 'Cat  b', about: 'a cat', loops: ['run'] })
    eq([st.meta({ id: 'maid', name: 'x' }), st.meta({ id: '../x', name: 'x' }), st.meta({ id: 'cat' })], [null, null, null])
    const sha = 'a'.repeat(64), res = o => ({ ok: true, status: 200, json: async () => o })
    const cat = await st.catalog(async () => res({ skins: [{ id: 'cat', name: 'Cat', sha256: sha, size: 5, preview: 'https://evil/x', zip: 'https://evil/y' }, { id: 'cat', name: 'Twice', sha256: sha }, { id: 'dog', name: 'Dog', sha256: 'nope' }, { id: 'bee', name: 'Bee', sha256: sha }] }))
    eq(cat, [{ id: 'cat', name: 'Cat', about: '', loops: [], sha256: sha, size: 5, preview: st.BASE + 'cat.webp' }])
    eq(await st.catalog(async () => ({ ok: false, status: 404 })), [])
    if (process.platform !== 'darwin') return          // packing and unpacking use ditto
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'skin-test-')), root = path.join(tmp, 'root')
    try {
      const src = path.join(tmp, 'cat'), pic = fs.readFileSync(path.join(__dirname, 'skins', 'maid', '0.webp'))
      for (let c = 0; c < 8; c++) { fs.mkdirSync(path.join(src, String(c)), { recursive: true }); for (const n of [...st.MOODS, 'a-run', 'a-idle', 'a-sleep']) fs.writeFileSync(path.join(src, String(c), n + '.webp'), pic) }
      fs.writeFileSync(path.join(src, 'skin.json'), JSON.stringify({ id: 'cat', name: 'Cat', about: 'A cat', loops: st.LOOPS }))
      const zip = path.join(tmp, 'cat.zip'); execFileSync('ditto', ['-c', '-k', '--keepParent', src, zip])
      const e = { id: 'cat', name: 'Cat', sha256: await st.sha256(zip) }
      await assert.rejects(st.unpack(zip, { ...e, sha256: sha }, root), /does not match/)
      await assert.rejects(st.unpack(zip, { ...e, id: 'dog' }, root), /not the skin/)
      eq((await st.unpack(zip, e, root)).loops, ['run', 'idle', 'sleep'])
      const got = st.installed(root)
      eq(got.map(k => [k.id, k.name, k.loops.length]), [['cat', 'Cat', 3]]); assert.ok(got[0].dir.startsWith('file://') && got[0].dir.endsWith('/root/cat'))
      fs.writeFileSync(path.join(root, 'cat', '0', 'run.sh'), 'x'); eq(st.installed(root), [], 'a skin folder with anything but pictures in it is not used')
      fs.rmSync(path.join(root, 'cat', '0', 'run.sh')); fs.writeFileSync(path.join(root, 'cat', '0', 'happy.webp'), 'not a picture'); eq(st.installed(root), [])
      st.remove('cat', root); eq(fs.existsSync(path.join(root, 'cat')), false); assert.throws(() => st.remove('maid', root)); assert.throws(() => st.remove('../x', root))
    } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
  })().catch(e => { console.error(e); process.exit(1) })
  // Queen dispatches and group mentions never trigger a relay
  eq(relayPlan([A0 = { id: 'A', name: 'W', status: 'idle' }, { id: 'B', name: 'R', status: 'idle', after: { ids: ['A'], prompt: 'x' } }], A0, 'ok', { why: 'queen' }), [])
  eq(relayPlan([A0, { id: 'B', name: 'R', status: 'idle', after: { ids: ['A'], prompt: 'x' } }], A0, 'ok', { why: 'room' }), [])
}

// Context meter and compaction events
{
  const got = [], ctx = []
  const p = core.makeParser(e => got.push(e), () => {}, () => {}, c => ctx.push(c))
  const feed = o => p.feed(JSON.stringify(o) + '\n')
  feed({ type: 'assistant', message: { content: [{ type: 'text', text: 'hi' }], usage: { input_tokens: 2, cache_read_input_tokens: 11370, cache_creation_input_tokens: 19970, output_tokens: 4 } } })
  feed({ type: 'assistant', parent_tool_use_id: 't1', message: { content: [], usage: { input_tokens: 999 } } })
  feed({ type: 'system', subtype: 'status', status: 'compacting' })
  feed({ type: 'system', subtype: 'compact_boundary', compact_metadata: { trigger: 'manual', pre_tokens: 31411, post_tokens: 11617 } })
  feed({ type: 'system', subtype: 'compact_boundary', compact_metadata: { trigger: 'auto', pre_tokens: 180000, post_tokens: 20000 } })
  feed({ type: 'user', message: { role: 'user', content: 'This session is being continued…' } })
  feed({ type: 'result', usage: {}, modelUsage: { a: { contextWindow: 200000 }, b: { contextWindow: 1000000 } } })
  eq(ctx, [{ used: 31342 }, { used: 11617 }, { used: 20000 }, { window: 1000000 }])
  eq(got.map(e => e.text), ['hi', 'Compacting the conversation…', 'Compacted: 31.4k → 11.6k tokens', 'Context was full; compacted: 180k → 20.0k tokens'])
}

// Streaming replies, sub-agents, plan mode
{
  const got = [], parts = []
  const p = core.makeParser(e => got.push(e), () => {}, () => {}, () => {}, v => parts.push(v))
  const feed = o => p.feed(JSON.stringify(o) + '\n')
  const ev = (event, parent) => feed({ type: 'stream_event', event, parent_tool_use_id: parent || null })
  ev({ type: 'content_block_start', content_block: { type: 'thinking' } })
  ev({ type: 'content_block_start', content_block: { type: 'text', text: '' } })
  ev({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hel' } }); ev({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'lo' } })
  ev({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'ignored' } }, 't1')
  ev({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{' } })
  feed({ type: 'assistant', message: { content: [{ type: 'text', text: 'Hello' }, { type: 'tool_use', name: 'Agent', id: 't1', input: { description: 'look' } }] } })
  feed({ type: 'assistant', parent_tool_use_id: 't1', message: { content: [{ type: 'text', text: 'sub says' }, { type: 'tool_use', name: 'Read', id: 't2', input: { file_path: 'a.js' } }] } })
  feed({ type: 'user', parent_tool_use_id: 't1', message: { content: [{ type: 'tool_result', tool_use_id: 't2', content: 'x' }] } })
  ev({ type: 'content_block_start', content_block: { type: 'text', text: '' } }); ev({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Done' } })
  eq(parts, [{ thinking: true }, { text: 'Hel' }, { text: 'Hello' }, null, { text: 'Done' }])
  eq(got.map(e => [e.role, e.name || e.text, !!e.sub]), [['assistant', 'Hello', false], ['tool', 'Agent', false], ['assistant', 'sub says', true], ['tool', 'Read', true], ['out', 'x', true]])
  eq(command({ engine: 'claude', permission: 'plan' }, 'hi').args.slice(-2), ['--permission-mode', 'plan'])
  eq(command({ engine: 'codex', permission: 'plan' }, 'hi').args.includes('workspace-write'), true)
}

// File browser
{
  const files = require('./files')
  const root = path.join(tmp, 'fb'), out = path.join(tmp, 'fb-out')
  fs.mkdirSync(path.join(root, 'src', 'deep'), { recursive: true }); fs.mkdirSync(path.join(root, '.git')); fs.mkdirSync(out)
  fs.writeFileSync(path.join(root, 'b.txt'), 'one\ntwo\n'); fs.writeFileSync(path.join(root, 'a10.js'), 'x'); fs.writeFileSync(path.join(root, 'a2.js'), 'x')
  fs.writeFileSync(path.join(root, 'src', 'deep', 'm.js'), 'let a'); fs.writeFileSync(path.join(root, 'blob.bin'), Buffer.from([1, 0, 2])); fs.writeFileSync(path.join(root, 'p.png'), 'x')
  fs.writeFileSync(path.join(out, 'secret.txt'), 's'); fs.symlinkSync(path.join(out, 'secret.txt'), path.join(root, 'leak.txt'))
  const R = fs.realpathSync(root)
  eq(files.list(root, '').items.map(i => i.name), ['src', 'a2.js', 'a10.js', 'b.txt', 'blob.bin', 'leak.txt', 'p.png'])
  eq(files.list(root, 'src'), { items: [{ name: 'deep', dir: true }], more: 0 })
  assert.throws(() => files.list(root, '..'), /Not inside/); assert.throws(() => files.list(root, 'nope'), /Not inside/)
  { const { mtime, ...got } = files.read(root, 'b.txt'); eq(got, { kind: 'text', abs: path.join(R, 'b.txt'), size: 8, cut: false, text: 'one\ntwo\n' }); assert.ok(mtime > 0) }
  eq([files.read(root, 'blob.bin').kind, files.read(root, 'p.png').kind], ['binary', 'image'])
  assert.throws(() => files.read(root, 'leak.txt'), /Not inside/); assert.throws(() => files.read(root, '../fb-out/secret.txt'), /Not inside/); assert.throws(() => files.read(root, 'src'), /folder/)
  eq(files.locate(root, 'src/deep/m.js:12:3'), { abs: path.join(R, 'src/deep/m.js'), rel: 'src/deep/m.js', dir: false, line: 12 })
  eq(files.locate(root, './b.txt#L2-L5').line, 2); eq(files.locate(root, 'file://' + path.join(R, 'b.txt')).rel, 'b.txt')
  eq(files.locate(root, 'src/'), { abs: path.join(R, 'src'), rel: 'src', dir: true, line: 0 }); eq(files.locate(root, '.').rel, '')
  eq(files.locate(root, '../fb-out/secret.txt').rel, null); eq(files.locate(root, 'leak.txt').rel, null)
  eq(files.locate(root, '~/secret.txt', out).rel, null); eq(files.readAt(files.locate(root, '~/secret.txt', out).abs).text, 's')
  eq([files.locate(root, 'missing.js:3'), files.locate(root, ''), files.locate(root, '1.0.0')], [null, null, null])
  fs.mkdirSync(path.join(root, 'node_modules', 'm'), { recursive: true }); fs.writeFileSync(path.join(root, 'node_modules', 'm', 'main.js'), 'x')
  fs.mkdirSync(path.join(root, 'out')); fs.writeFileSync(path.join(root, 'out', 'clip.MP4'), 'v'); fs.writeFileSync(path.join(root, 'out', 'page.html'), '<p>'); fs.writeFileSync(path.join(root, 'node_modules', 'm', 'logo.png'), 'x')
  fs.utimesSync(path.join(root, 'out', 'clip.MP4'), 9e9, 9e9); fs.utimesSync(path.join(root, 'out', 'page.html'), 8e9, 8e9)
  const med = files.media(root)
  eq(med.items.slice(0, 2).map(m => [m.rel, m.kind]), [['out/clip.MP4', 'video'], ['out/page.html', 'web']])
  assert.ok(med.items.some(m => m.rel === 'p.png' && m.kind === 'image') && med.items.some(m => m.rel === 'b.txt' && m.kind === 'doc'))
  assert.ok(!med.items.some(m => /node_modules|\.js$|blob\.bin/.test(m.rel)))
  eq(files.media(root, 1).more, med.items.length - 1); eq([files.mediaKind('a.MP3'), files.mediaKind('a.js'), files.mediaKind('noext')], ['audio', '', ''])
  eq(files.search(root, 'm', 10, 1), ['src/deep/m.js'])
  eq(files.search(root, 'A', 10, 1).slice(0, 2), ['a2.js', 'a10.js'])
  eq(files.search(root, '', 3, 1), ['src/', 'a2.js', 'b.txt']); eq(files.search(root, 'deep/m', 10, 1), ['src/deep/m.js']); eq(files.search(root, 'zzz', 10, 1), [])
  // text search: case-insensitive unless the query has a capital; binaries and images are skipped
  eq(files.grep(root, 'TWO').hits, []); eq(files.grep(root, 'two').hits, [{ rel: 'b.txt', line: 2, col: 0, text: 'two' }]); eq(files.grep(root, 'let').hits.map(h => h.rel + ':' + h.line), ['src/deep/m.js:1']); eq(files.grep(root, ' '), { hits: [], more: false })
  // editing: create, rename, save. Nothing leaves the folder, nothing is replaced
  eq(files.create(root, 'src/new.txt'), { rel: 'src/new.txt', dir: false }); eq(files.create(root, 'docs', true), { rel: 'docs', dir: true })
  assert.throws(() => files.create(root, 'src/new.txt'), /already there/); assert.throws(() => files.create(root, '../x.txt'), /Not inside/); assert.throws(() => files.create(root, 'nope/x.txt'), /Not inside/); assert.throws(() => files.create(root, 'src/..'), /cannot be used/)
  eq(files.rename(root, 'src/new.txt', 'docs/n.txt'), { rel: 'docs/n.txt' }); assert.ok(!fs.existsSync(path.join(root, 'src', 'new.txt')))
  assert.throws(() => files.rename(root, 'docs/n.txt', 'b.txt'), /already there/); assert.throws(() => files.rename(root, 'docs', 'docs/sub'), /into itself/); assert.throws(() => files.rename(root, '', 'x'), /itself/); assert.throws(() => files.rename(root, 'docs/n.txt', '../n.txt'), /Not inside/)
  eq(files.rename(root, 'leak.txt', 'link.txt'), { rel: 'link.txt' }); assert.ok(fs.lstatSync(path.join(root, 'link.txt')).isSymbolicLink() && fs.existsSync(path.join(out, 'secret.txt')))      // the link moved, not its target
  eq(files.entry(root, 'link.txt'), path.join(R, 'link.txt')); assert.throws(() => files.entry(root, ''), /itself/); assert.throws(() => files.entry(root, 'gone'), /Nothing/)
  const was = files.read(root, 'docs/n.txt'); eq([was.kind, was.text], ['text', ''])
  const w = files.write(root, 'docs/n.txt', 'héllo\n', { mtime: was.mtime }); eq([w.size, fs.readFileSync(path.join(root, 'docs', 'n.txt'), 'utf8')], [7, 'héllo\n'])
  fs.utimesSync(path.join(root, 'docs', 'n.txt'), new Date(), new Date(Date.now() + 5000))                                   // changed on disk since it was read
  eq(files.write(root, 'docs/n.txt', 'mine', { mtime: w.mtime }), { changed: true }); eq(fs.readFileSync(path.join(root, 'docs', 'n.txt'), 'utf8'), 'héllo\n')
  assert.ok(files.write(root, 'docs/n.txt', 'mine', { mtime: w.mtime, force: true }).size === 4)
  assert.throws(() => files.write(root, 'link.txt', 'x'), /Not inside/); assert.throws(() => files.write(root, 'docs', 'x'), /regular file/); assert.throws(() => files.write(root, '../fb-out/secret.txt', 'x'), /Not inside/)
  eq(fs.readFileSync(path.join(out, 'secret.txt'), 'utf8'), 's')
}

fs.rmSync(tmp, { recursive: true, force: true })
{ // token savers
  const B = { engine: 'claude', sessionId: 's', context: { used: 120000, window: 200000 }, lastEndAt: 1000 }
  assert.ok(/60% full \(120k tokens\)/.test(core.compactWhy(B, { compactAt: 50 }, 2000)))
  eq(core.compactWhy(B, { compactAt: 70 }, 2000), '')
  assert.ok(/idle for 2 h/.test(core.compactWhy(B, { compactAt: 0 }, 1000 + 2 * 3600000)))
  eq([core.compactWhy(B, { compactAt: 0, compactCold: false }, 1e10), core.compactWhy({ ...B, context: { used: 50000, window: 1e6 } }, { compactAt: 50 }, 1e10)], ['', ''])
  eq(core.snippet('Hello World', 'WORLD'), { text: 'Hello World', at: 6, len: 5 }); eq(core.snippet('abc', 'zz'), null); eq(core.snippet('abc', ''), null)
  { const s = core.snippet('x'.repeat(100) + ' the\nneedle here ' + 'y'.repeat(200), 'needle', 60); assert.ok(s.text.startsWith('…') && s.text.endsWith('…') && s.text.slice(s.at, s.at + s.len) === 'needle' && !s.text.includes('\n')) }
  // a 1M window: the percentage counts against 200k at most
  eq([core.compactWhy({ ...B, context: { used: 99000, window: 1e6 } }, { compactAt: 50 }, 2000), core.compactWhy({ ...B, context: { used: 101000, window: 1e6 } }, { compactAt: 50 }, 2000), core.compactWhy({ ...B, context: { used: 101000 } }, { compactAt: 50 }, 2000)],
    ['', 'This session holds 101k tokens: compacting first', 'This session holds 101k tokens: compacting first'])
  // room is made after the answer, unless the next round may not fit
  eq([core.tight({ context: { used: 231000, window: 1e6 } }), core.tight({ context: { used: 860000, window: 1e6 } }), core.tight({ context: { used: 171000 } }), core.tight({})], [false, true, true, false])
  eq([core.compactWhy({ ...B, engine: 'codex' }, { compactAt: 50 }), core.compactWhy({ ...B, sessionId: '' }, { compactAt: 50 }), core.compactWhy({ ...B, context: undefined }, { compactAt: 50 })], ['', '', ''])
  const args = x => core.command({ engine: 'claude', workspace: '/tmp', ...x }, 'hi', { mcp: '{"x":1}' }).args
  eq([core.mcpPrefix('claude.ai Google Drive'), core.mcpPrefix('plugin:engineering:slack'), core.mcpPrefix('audiee'), core.mcpPrefix('claude.ai Interactive Brokers (IBKR)')], ['mcp__claude_ai_Google_Drive', 'mcp__plugin_engineering_slack', 'mcp__audiee', 'mcp__claude_ai_Interactive_Brokers_IBKR'])
  eq(args({ mcpOff: ['audiee', 'claude.ai Gmail'] })[args({}).indexOf('--disallowedTools') + 1], core.HEADLESS_OFF + ',mcp__audiee,mcp__claude_ai_Gmail')
  eq(args({ mcpOff: ['audiee'], noMcp: true })[args({}).indexOf('--disallowedTools') + 1], core.HEADLESS_OFF)
  eq(core.parseInit({ type: 'system', subtype: 'init', tools: ['Read', 'mcp__audiee__a', 'mcp__audiee__b', 'mcp__claude_ai_Gmail__send'], skills: ['z', 'eng:debug'], mcp_servers: [{ name: 'audiee', status: 'connected', source: 'user' }, { name: 'claude.ai Gmail', status: 'needs-auth', source: 'claudeai' }, { name: 'plugin:eng:slack', status: 'failed', source: 'plugin' }] }),
    { servers: [{ name: 'audiee', label: 'audiee', source: 'user', status: 'connected', tools: 2 }, { name: 'claude.ai Gmail', label: 'Gmail', source: 'claude.ai', status: 'needs-auth', tools: 1 }, { name: 'plugin:eng:slack', label: 'slack', source: 'plugin eng', status: 'failed', tools: 0 }], skills: ['eng:debug', 'z'] })
  eq(core.parseInit({ type: 'assistant' }), null)
  assert.ok(args({ noSkills: true }).includes('--disable-slash-commands') && !args({}).includes('--disable-slash-commands'))
  assert.ok(!args({}).includes('--chrome') && args({ chrome: true }).includes('--chrome'))
  assert.ok(core.howTo('claude').includes('curl -fsSL https://claude.ai/install.sh | bash') && core.howTo('claude').includes('`claude`'))
  assert.ok(core.howTo('antigravity').includes('see https://') && core.howTo('dsh') === '' && core.howTo('nope') === '')
  // a bee with Chrome gets the approval card at every level, and never skips permissions
  for (const permission of ['ask', 'safe', 'full', 'plan']) {
    const x = core.command({ engine: 'claude', workspace: '/tmp', chrome: true, permission }, 'x', { mcp: '{}' }).args
    assert.ok(x.includes('--permission-prompt-tool') && !x.includes('--dangerously-skip-permissions'), permission)
    eq(x[x.indexOf('--permission-mode') + 1], permission === 'plan' ? 'plan' : 'acceptEdits')
  }
  assert.ok(args({ permission: 'full' }).includes('--dangerously-skip-permissions') && !args({ permission: 'safe' }).includes('--permission-prompt-tool'))
  assert.ok(!core.command({ engine: 'claude', workspace: '/tmp', noSkills: true }, '/compact keep the plan').args.includes('--disable-slash-commands'))
  assert.ok(args({ noMcp: true, permission: 'full' }).join(' ').endsWith('--strict-mcp-config --mcp-config {"mcpServers":{}}'))
  eq(args({ noMcp: true, permission: 'ask' }).filter(x => x === '--mcp-config').length, 1)
  assert.ok(args({ noMcp: true, permission: 'ask' }).includes('--strict-mcp-config') && !args({ permission: 'full' }).includes('--strict-mcp-config'))
}
{ // ranks
  const c = require('./common.js')
  eq([0, 4, 5, 19, 20, 50, 120, 300, 9999].map(x => c.rankOf(x).name), ['Bronze', 'Bronze', 'Silver', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Master'])
  eq(['Gardening failed: claude exit code 143', 'Dreaming failed: It took too long', 'Failed to start: claude command not found', 'API Error: 429 rate limit', 'Please log in', 'Gardening failed: Unexpected token'].map(c.gentle),
    ['got interrupted while gardening, will try again later', 'took too long while dreaming and stopped for now', "can't find its command. Is the CLI installed?", 'ran into a rate limit and is taking a breather', 'needs you to sign in again', 'hit a snag while gardening: Unexpected token'])
  eq([c.rankOf(undefined).i, c.rankOf(-3).xp, c.rankOf(7).need, c.rankOf(7).next, c.rankOf(400).next, c.rankOf(400).pct], [0, 0, 13, 'Gold', '', 1])
  const plain = c.beeSvg('#abc'), gold = c.beeSvg('#abc', 'happy', 44, false, '', '', 2)
  assert.ok(plain.includes('fill="#3A2E22"/></g>') && gold.includes('#E2A93A') && gold !== plain && c.beeSvg('#abc', 'happy', 44, false, '', '', 99) === plain)
}
{ // upgrade
  const up = require('./update.js')
  eq([up.newer('v1.2.0', '1.1.9'), up.newer('1.10.0', '1.9.3'), up.newer('1.1.0', '1.1.0'), up.newer('v1.0.0', '1.1.0'), up.newer('2.0', '1.9.9')], [true, true, false, false, true])
  eq(up.bundleOf('/private/var/folders/x/AppTranslocation/ABC/d/Agent Hive.app/Contents/MacOS/Agent Hive'), '')
  eq(up.bundleOf(path.join(__dirname, 'node_modules/electron/dist/x')), '')
  const fake = body => async () => ({ status: 200, ok: true, json: async () => body })
  up.latest(fake({ tag_name: 'v1.2.0', body: 'notes', html_url: 'u' })).then(r => eq(r, { version: '1.2.0', tag: 'v1.2.0', notes: 'notes', url: 'u' }))
  up.latest(fake({ tag_name: 'nightly' })).then(r => eq(r, null))
  up.latest(async () => ({ status: 404 })).then(r => eq(r, null))
}
{ // a bee takes a second bee of its squad to wait for
  const Team = require('./team.js')
  const g = [{ id: '1', name: 'One' }, { id: '2', name: 'Two', after: { ids: ['1'] } }, { id: '3', name: 'Three', after: { ids: ['1'] } }, { id: '4', name: 'Four', after: { ids: ['2'] } }]
  const by = id => g.find(x => x.id === id), why = (b, u) => Team.alsoWhy(g, by(b), by(u))
  eq(why('4', '3'), '')                                                     // 2 + 3 → 4
  eq(why('4', '2'), 'Four already follows Two')
  eq(why('4', '1'), '')                                                     // a bee and the bee that worked on its result
  eq(why('1', '4'), 'Four comes after One: that would be a circle')
  eq(why('2', '4'), 'Four comes after Two: that would be a circle')
  eq(why('3', '4'), '')
  eq([Team.comesAfter(g, '4', '1'), Team.comesAfter(g, '1', '4'), Team.comesAfter(g, '3', '2')], [true, false, false])
  eq(core.TEAM_MAX, 6)
}
{ // Queen on a CLI without tools: her actions come as text
  const q = require('./queen.js')
  const r = q.parseActions('I will ask Mochi.\n\n```hive\n{"tool":"dispatch","bee":"Mochi","kind":"task","task":"fix it"}\n{"tool":"nope"}\nbroken\n```\n')
  eq(r.text, 'I will ask Mochi.')
  eq(r.actions, [{ tool: 'dispatch', args: { bee: 'Mochi', kind: 'task', task: 'fix it' } }])
  eq(r.bad.length, 2)
  eq(q.parseActions('x\n```hive\n[{"tool":"read","bee":"Pip"},{"tool":"stop","bee":"Pip"}]\n```').actions.map(a => a.tool), ['read', 'stop'])
  eq(q.parseActions('Nothing to do.'), { text: 'Nothing to do.', actions: [], bad: [] })
  assert.ok(q.SYS_TEXT.includes('```hive') && !q.SYS_TEXT.includes('You only use the hive tools'))
  eq(q.sumWhy(100000, { compactAt: 50 }), '')
  assert.ok(q.sumWhy(200000, { compactAt: 50 }).includes('50k tokens'))
  eq(q.sumWhy(900000, { compactAt: 0 }), '')
  eq(q.digest([{ who: 'user', text: 'fix the bug' }, { kind: 'system', text: 'x' }, { who: 'queen', name: 'Queen', text: ' on it ' }, { name: 'Mochi', text: '' }]), 'User: fix the bug\nQueen: on it')
  eq(q.digest([{ who: 'user', text: 'a'.repeat(50) }, { who: 'user', text: 'last' }], 20), 'User: last')
}
{ // handoff conditions
  const c = require('./core'), ev = require('./events')
  eq(c.parseGate('VERDICT: NO\nWHY: the rate is 7.2%, not below 5%'), { ok: false, why: 'the rate is 7.2%, not below 5%' })
  eq(c.parseGate('**VERDICT:** yes\n**WHY:** 转化率为 4.1%').ok, true); eq(c.parseGate('VERDICT：UNSURE').ok, null); eq(c.parseGate('I think so').ok, null); eq(c.parseGate('').why, 'the check gave no clear answer')
  eq(c.gateLine({ ok: true, why: 'rate is 4%' }, 'Bob', 'rate below 5%'), { gate: 'yes', start: true, text: 'Handed to Bob. rate is 4%.' })
  eq(c.gateLine({ ok: false, why: 'rate is 7%.' }, 'Bob', 'rate below 5%').start, false)
  eq([c.gateLine({ ok: null, why: 'x' }, 'Bob', 'w').start, c.gateLine({ ok: null, why: 'x' }, 'Bob', 'w', 'start').start, c.gateLine({ ok: null, why: '' }, 'Bob', 'w', 'start').gate], [false, true, 'unsure'])
  assert.ok(c.gatePrompt('  rate\n below 5% ', 'Ann', 'x'.repeat(30000)).length < 16500 && c.gatePrompt('rate\nbelow', 'Ann', 'r').includes('Condition: rate below\n'))
  const A = { id: 'a', name: 'A', status: 'idle' }, B = { id: 'b', name: 'B', status: 'idle', after: { ids: ['a'], prompt: '{reply}', when: ' rate below 5% ', unsure: 'start' } }, C = { id: 'c', name: 'C', status: 'idle', after: { ids: ['a'], prompt: '{reply}' } }
  const st = c.relayPlan([A, B, C], A, 'rate 4%', { why: 'manual' }).filter(s => s.run)
  eq(st.map(s => [s.run, s.when, s.unsure, s.said]), [['b', 'rate below 5%', 'start', 'rate 4%'], ['c', undefined, undefined, undefined]])
  eq(ev.parseEvent({ type: 'bee', ids: ['a'], when: ' tests  failed ', unsure: 'start' }, [A, B], 'b'), { type: 'bee', cooldown: 5, ids: ['a'], on: 'done', when: 'tests failed', unsure: 'start' })
  eq('when' in ev.parseEvent({ type: 'bee', ids: ['a'], unsure: 'start' }, [A, B], 'b'), false)
}
{ // layered memory
  const L = require('./layers'), T = '2026-11-20'
  const old = '## Build\n- Deploys with pnpm (2026-03-14, confirmed 2026-10-01)\n- Tests run with vitest\n\nPlain line (2026-05-01)'
  const l = L.fromPage(old, T)
  eq(l.obs.map(o => [o.text, o.sec, o.first, o.last, o.n, o.early]), [['Deploys with pnpm', 'Build', '2026-03-14', '2026-10-01', 1, true], ['Tests run with vitest', 'Build', T, T, 1, true], ['Plain line', 'Build', '2026-05-01', '2026-05-01', 1, true]])
  eq(L.norm('- Deploys with pnpm. (2026-03-14, confirmed 2026-10-01, ×3)'), 'deploys with pnpm')
  const agents = [{ id: 'a1', name: 'Mochi' }, { id: 'a2', name: 'Puff' }], mem = { hive: L.empty(), agents: { a1: l, a2: L.empty() } }
  const got = L.apply(mem, { facts: [
    { key: 'a1', bee: 'a1', day: '2026-11-19', text: 'Deployed with pnpm again', quote: 'pnpm deploy', obs: 'o1', about: ['pnpm'], also: ['部署'] },
    { key: 'a1', bee: 'a1', day: '2026-11-19', text: 'Switched tests to jest', obs: 'new:1', says: 'Tests run with jest', replaces: 'o2', kind: 'lasting' },
    { key: 'a1', bee: 'a1', day: '2026-11-18', text: 'Another jest run', obs: 'new:1', says: 'ignored wording' },
    { key: 'a1', bee: 'a1', day: '2099-01-01', text: 'v3 is in progress', obs: 'new:2', says: 'v3 is in progress', kind: 'state' },
    { key: 'hive', bee: 'a2', text: 'User wants short answers', obs: 'new:1', says: 'The user wants short answers', sec: 'Nonsense' },
    { key: 'hive', bee: 'a2', text: 'Puff builds the website', obs: 'new:2', says: 'Puff: builds the website', sec: 'The hive' },
    { key: 'ghost', text: 'x', obs: 'new:9', says: 'x' }, { key: 'a1', text: '' }, null,
  ] }, agents, T)
  eq(got.sort(), ['a1', 'hive'])
  const o = id => l.obs.find(x => x.id === id)
  eq([o('o1').n, o('o1').last, o('o1').early, o('o1').facts.length], [2, '2026-11-19', undefined, 1])
  eq([o('o2').state, o('o2').by, o('o2').until], ['replaced', 'o4', '2026-11-19'])
  eq([o('o4').text, o('o4').n, o('o4').first, o('o4').last, o('o4').facts.length], ['Tests run with jest', 2, '2026-11-18', '2026-11-19', 2])
  eq([o('o5').kind, o('o5').first], ['state', T]); eq(l.facts.length, 4); eq(l.facts[0].also, ['部署'])
  eq(mem.hive.obs.map(x => [x.sec, x.bee]), [['The user', undefined], ['The hive', 'a2']])
  L.rank(l, 'a1', T); eq(l.obs.map(x => x.state), ['on', 'replaced', 'on', 'on', 'on'])
  const page = L.render(l, 'a1')
  assert.ok(page.includes('## Build\n- Deploys with pnpm (2026-03-14, confirmed 2026-11-19, ×2)') && page.includes('- Tests run with jest (2026-11-18, confirmed 2026-11-19, ×2)') && !page.includes('vitest'))
  // a state observation nobody confirmed for more than 60 days leaves the page; a lasting one stays
  L.rank(l, 'a1', '2027-03-01'); eq([o('o5').state, o('o1').state], ['kept', 'on']); L.rank(l, 'a1', T)
  // the page holds 40 lines; the least confirmed step down, the user's own lines never do
  { const big = L.empty(); for (let i = 0; i < 50; i++) L.apply({ hive: L.empty(), agents: { a1: big } }, { facts: [{ key: 'a1', text: 'fact ' + i, obs: 'new:1', says: 'obs ' + i }, ...(i < 5 ? [{ key: 'a1', text: 'again ' + i, obs: 'new:1' }] : [])] }, agents, T)
    L.syncFromPage(big, '', T); eq(big.obs.every(x => x.state === 'kept'), true)
    L.rank(big, 'a1', T); eq([big.obs.filter(x => x.state === 'on').length, big.obs.slice(0, 5).every(x => x.state === 'on')], [40, true]) }
  // the user edits the page: a new line is theirs, a removed line is wrong and does not come back
  L.syncFromPage(l, page.replace('- Plain line (2026-05-01)', '').trim() + '\n- Always ask before deleting files', T)
  eq([o('o3').state, o('o3').wrong, l.obs[5].state, l.obs[5].text, o('o1').state], ['replaced', true, 'user', 'Always ask before deleting files', 'on'])
  eq(L.apply(mem, { facts: [{ key: 'a1', text: 'Plain line', obs: 'new:1', says: 'Plain line.' }] }, agents, T), []); eq(o('o3').state, 'replaced')
  L.apply(mem, { facts: [{ key: 'a1', text: 'ask first', obs: 'o6', says: 'reworded', replaces: 'o6' }, { key: 'a1', text: 'no asking', obs: 'new:1', says: 'Never ask', replaces: 'o6' }] }, agents, T)
  eq([l.obs[5].text, l.obs[5].state, l.obs[5].n], ['Always ask before deleting files', 'user', 2])          // never reworded, never replaced
  eq(L.reject(l, 'o1', T), true); eq(L.reject(l, 'o1', T), false); eq(L.reject(l, 'nope', T), false); L.rank(l, 'a1', T)
  assert.ok(!L.render(l, 'a1').includes('pnpm') && L.render(l, 'a1').includes('- Always ask before deleting files (' + T + ', ×2, yours)'))
  const p = L.prompt(mem, { a1: 'Mochi, working on web' }, 'LOGS', { today: T })
  assert.ok(p.includes('## key "a1" (bee Mochi, working on web)') && p.includes('o4 [×2, 2026-11-18 → 2026-11-19] Tests run with jest') && p.includes('marked these as wrong') && p.includes('- Deploys with pnpm') && !p.includes('vitest') && p.endsWith('LOGS'))
  const v = L.view(l)
  eq([v.on[0].state, v.replaced.some(r => r.text === 'Tests run with vitest' && r.by === 'Tests run with jest' && r.because.name === 'Mochi'), v.replaced.find(r => r.text === 'Plain line').why], ['user', true, 'Removed by you'])
  eq(v.on.find(r => r.text === 'Tests run with jest').facts.map(f => f.text), ['Switched tests to jest', 'Another jest run'])
  // the shared memory drops the lines of a bee that is gone
  L.rank(mem.hive, 'hive', T, ['a1']); eq(mem.hive.obs.map(x => x.state), ['on', 'replaced']); assert.ok(L.render(mem.hive, 'hive').startsWith('## The user\n- The user wants short answers'))
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'layers-')); L.save(root, 'a1', l); eq(L.load(root, 'a1').obs.length, l.obs.length); eq(L.load(root, 'zz'), null); assert.throws(() => L.load(root, '../x'), /Invalid/); L.remove(root, 'a1'); eq(L.load(root, 'a1'), null)
  // day markers in the transcript
  assert.ok(/--- \d{4}-\d\d-\d\d ---\n\[user\] hi\n\[assistant\] yo/.test(garden.transcript([{ agent: { name: 'A', id: 'a', task: 't', engine: 'claude' }, entries: [{ role: 'user', text: 'hi', t: 1795000000000 }, { role: 'assistant', text: 'yo', t: 1795000001000 }] }])))
}
{ // a bee's role, project notes, and who a skill is for
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-')), home = fs.mkdtempSync(path.join(os.tmpdir(), 'home-'))
  const p = { id: garden.projectId('/w/shop'), name: 'Shop' }, a = { id: 'a1', soul: 'You own the checkout.' }, b = { id: 'b2' }
  assert.ok(garden.PROJECT.test(p.id) && p.id === garden.projectId('/w/shop/') && p.id !== garden.projectId('/w/blog'))
  for (const n of ['for-all', 'for-a', 'for-shop']) garden.saveSkill(root, n, `---\nname: ${n}\ndescription: d\n---\nx`)
  garden.linkSkill(root, 'for-a', true, home)
  garden.setScope(root, 'for-a', { bees: ['a1', 'a1', '../x', 7] }, home); garden.setScope(root, 'for-shop', { projects: [p.id] }, home)
  eq(garden.isLinked(root, 'for-a', home), false)                               // installed in Claude Code it would reach every session
  assert.throws(() => garden.linkSkill(root, 'for-a', true, home), /only for some bees/)
  eq(garden.scopes(root)['for-a'], { bees: ['a1'], projects: [] })
  const names = (x, pid) => garden.skillsFor(root, x, pid).map(s => s.name)
  eq([names(a, p.id), names(b, p.id), names(b), names({ id: 'b2', skillsOff: ['for-all'] }, p.id)], [['for-a', 'for-all', 'for-shop'], ['for-all', 'for-shop'], ['for-all'], ['for-shop']])
  garden.writeMemory(root, p.id, '- Never push to main'); garden.writeMemory(root, 'hive', '- Short answers')
  assert.ok(fs.existsSync(path.join(root, 'memory', 'projects', p.id + '.md')))
  const pre = garden.preamble(root, a, { project: p }), bare = garden.preamble(root, a, { project: p, memory: false })
  assert.ok(['You own the checkout.', 'Notes for the project Shop', 'Never push to main', 'Short answers', 'for-a'].every(x => pre.includes(x)))
  assert.ok(bare.includes('Never push to main') && !bare.includes('Short answers') && !bare.includes('for-all'))      // memory switched off: only what the user wrote
  assert.ok(!garden.preamble(root, b).includes('checkout'))
  eq([garden.standingKey(garden.standing(root, b)), garden.standingKey('x') === garden.standingKey('y')], ['', false])
  assert.ok(garden.standingUpdate('NEW').includes('NEW') && garden.standingUpdate('').includes('no longer applies'))
  // the last bee of a list goes: the skill is for nobody, not for everybody
  garden.dropFromScopes(root, 'a1'); eq([names(a, p.id), names(b)], [['for-all', 'for-shop'], ['for-all']])
  // Gardener: a new skill may be for one bee; an existing one keeps its scope
  garden.applySkills(root, { skills: [{ name: 'new-b', description: 'd', body: 'b', for: 'b2' }, { name: 'new-x', description: 'd', body: 'b', for: 'ghost' }, { name: 'for-all', description: 'd', body: 'more', for: 'b2' }] }, [], ['b2'])
  eq([garden.scopes(root)['new-b'], garden.scopes(root)['new-x'], garden.scopes(root)['for-all']], [{ bees: ['b2'], projects: [] }, undefined, undefined])
  assert.ok(garden.gardenerPrompt(garden.listSkills(root), 'T', { b2: 'Puff' }).includes('## new-b [only for Puff]'))
  garden.deleteSkill(root, 'new-b', home); eq(garden.scopes(root)['new-b'], undefined)
}
{ // the built-in browser: addresses, what needs an OK, what is never typed, and that its scripts parse
  const w = require('./browsertools'), ok = (kind, name, o) => !w.risky({ kind, name, ...o })
  // the same tools as a shell command, for the engines without tools
  eq(w.cliArgs(['type', '3', 'hi there', 'submit=true']), { tool: 'browser_type', args: { element: 3, text: 'hi there', submit: true } })
  eq(w.cliArgs(['click', 'x=10', 'y=20']), { tool: 'browser_click', args: { x: 10, y: 20 } })
  eq(w.cliArgs(['open', 'example.com']), { tool: 'browser_open', args: { url: 'example.com' } })
  let none = ''; try { w.cliArgs(['nonsense']) } catch (e) { none = e.message }
  eq([/^No such command: nonsense/.test(none), w.TOOLS.every(t => w.cliHelp().includes('\n' + t.name.slice(8) + ' ')), /\.\./.test(w.cliHelp().replace(/…/g, '')), w.CLI_TEXT.includes('hive-browser open')], [true, true, false, true])
  eq(['browser_console', 'browser_eval', 'browser_viewport', 'browser_upload'].every(n => w.TOOLS.some(t => t.name === n) && w.SAYS[n] !== undefined), true)
  eq(['localhost:3000/a', '127.0.0.1:80', 'example.com', 'https://a.b/c', 'about:blank', ''].map(x => w.address(x)), ['http://localhost:3000/a', 'http://127.0.0.1:80', 'https://example.com', 'https://a.b/c', 'about:blank', ''])
  eq(w.address('two words', { search: true }), 'https://www.google.com/search?q=two%20words')
  for (const x of ['two words', 'javascript:alert(1)', 'data:text/html,x']) assert.throws(() => w.address(x))
  eq(['http://localhost:1', 'http://app.localhost', 'file:///a', 'https://localhost.evil.com', 'nonsense'].map(w.isLocal), [true, true, true, false, false])
  for (const x of ['Place order', 'Pay $12.00', 'Buy now', 'Send', 'Delete', '发送', '立即支付', 'Publish']) assert.ok(!ok('click', x), x)
  for (const x of ['Show more', 'Sign in', 'Next', 'Accept all', 'Payload', 'Postcards']) assert.ok(ok('click', x), x)
  assert.ok(ok('click', 'Reply', { link: true }) && ok('click', 'How to delete an account on any site', { link: true }) && !ok('click', 'Delete', { link: true }) && !ok('click', '', { frame: true }))
  assert.ok(!ok('click', 'Yes, I want to delete my account', { link: true }) && !ok('click', 'Click here to permanently delete this repository', { link: true }))
  for (const [name, o] of [['Pay now', {}], ['Delete repository', {}], ['Message #general', { box: true }], ['Type a message', { box: true, form: '' }]]) assert.ok(!ok('enter', name, o), name)
  assert.ok(ok('enter', 'Search', { search: true, box: true }))
  eq([['click', 'Reply'], ['click', 'Delete'], ['enter', 'Card', 'Pay'], ['click', '', '', true]].map(([kind, name, form, frame]) => w.final({ kind, name, form, frame })), [false, true, true, true])
  assert.ok(ok('enter', 'Search', { search: true, form: 'Send' }) && !ok('enter', 'Message', { form: 'Send' }) && ok('enter', 'City', { form: 'Next' }))
  eq(['4242 4242 4242 4242', '4242 4242 4242 4241', 'ghp_' + 'a1'.repeat(18), 'call 6512345678', 'hello'].map(w.secret), [true, false, true, false, false])
  for (const [k, f] of Object.entries(w.PAGE)) assert.doesNotThrow(() => new (require('vm').Script)(f(1, 'x"</script>')), k)
  const run = o => core.command({ engine: 'claude', workspace: '/tmp', permission: 'ask' }, 'x', { mcp: '{}', tools: true, ...o }).args.join(' ')
  assert.ok(run({ browser: true }).includes('mcp__hive__browser_open') && !run({}).includes('browser_open') && !run({}).includes(core.BROWSER_SYS))
}
{ // the tools a bee has: what it writes, when, limits, going back
  const bt = require('./beetools'), T = '2026-12-31'
  eq(['daily 09:00', 'every weekday at 21:30', 'weekly mon,thu 9am', 'monthly 1 12:30pm', 'every 30', 'every 45 minutes', 'every 2 hours', 'once 2027-01-15T09:00', 'weekly mon-fri 09:00', 'every monday, wednesday and friday at 9 am', 'weekly sat to mon 10:00', 'monthly 15th 09:00'].map(bt.parseWhen), [
    { mode: 'daily', time: '09:00' }, { mode: 'weekly', time: '21:30', days: [1, 2, 3, 4, 5] }, { mode: 'weekly', time: '09:00', days: [1, 4] }, { mode: 'monthly', time: '12:30', dom: 1 }, { mode: 'interval', every: 30 }, { mode: 'interval', every: 45 }, { mode: 'interval', every: 120 }, { mode: 'adhoc', at: '2027-01-15T09:00' },
    { mode: 'weekly', time: '09:00', days: [1, 2, 3, 4, 5] }, { mode: 'weekly', time: '09:00', days: [1, 3, 5] }, { mode: 'weekly', time: '10:00', days: [0, 1, 6] }, { mode: 'monthly', time: '09:00', dom: 15 }])
  for (const bad of ['', 'soon', 'daily', 'daily 25:00', 'weekly xyz 09:00', 'every 2', 'every 7 days', 'every 30 seconds', 'monthly 40 09:00', 'once tomorrow', 'daily 09:00 and 17:00', 'monthly 1,15 09:00', 'weekly mon-fri-sun 09:00', 'weekly month 09:00', 'daily except friday 09:00']) assert.throws(() => bt.parseWhen(bad), undefined, bad)
  // the block a CLI without tools ends its reply with
  const b = bt.parseBlock('Done.\n\n```hive\n{"remember": ["Ships on Friday"], "tasks": [{"text": "Write docs", "status": "todo"}, "Tidy"], "ask_user": {"question": "Blue?", "options": ["Yes"]}, "hand_off": {"bee": "Pip", "task": "x"}}\n```\n')
  eq([b.text, b.acts.map(x => x.tool)], ['Done.', ['remember', 'task', 'task', 'ask_user', 'hand_off']])
  eq([bt.parseBlock('No block').acts, bt.parseBlock('Hi\n```hive\nnot json\n```'), bt.parseBlock('```hive\n{"remember":["x"]}\n```\nand more text').acts], [[], { text: 'Hi', acts: [] }, []])
  eq(['token: abcd1234efgh', 'password is hunter2!', 'sk-ant-REDACTED', '密码是 abc12345', 'The token budget is 200k', 'Passwords are kept in 1Password'].map(bt.secretish), [true, true, true, true, false, false])
  eq(['ghp_' + 'a1'.repeat(18), 'sk_live_' + 'x'.repeat(20), 'AKIA' + 'B'.repeat(16), 'Uses sketch-ruler-component', 'The pk_customer_identifier column', 'skeleton-loading-states are used', 'sk-learn is spelled scikit-learn'].map(bt.secretish), [true, true, true, false, false, false, false])
  eq([' NO_REPLY ', '**NO_REPLY**', 'NO_REPLY: nothing', 'All good'].map(bt.quiet), [true, true, false, false])
  // usage limits: when it is over, 0 when it does not say, null when it is about something else
  const now = new Date('2026-12-31T14:00:00').getTime(), lim = s => bt.limitOf(s, now), hm = t => new Date(t).toString().slice(0, 21)
  eq([hm(lim("You've hit your limit · resets 3pm (America/New_York)")), hm(lim("You've hit your session limit · resets 9:30am")), hm(lim('You have hit your weekly limit · resets Jan 3 at 9am')), lim('Claude AI usage limit reached|1798767600'), lim('Usage limit reached, try again in 1 hour 5 minutes') - now],
    ['Thu Dec 31 2026 15:00', 'Fri Jan 01 2027 09:30', 'Sun Jan 03 2027 09:00', 1798767600000, 65 * 60000])
  eq([lim('usage limit reached'), lim('TypeError: x is not a function'), lim('The rate limiter resets every hour')], [0, null, null])
  // where a session can be picked up
  const L = [{ role: 'user', t: 1 }, { role: 'assistant', uid: 'u1' }, { role: 'run', sid: 's1' }, { role: 'user', t: 2 }, { role: 'assistant', uid: 'u2' }, { role: 'assistant', sub: true, uid: 'x' }, { role: 'run', sid: 's1' }, { role: 'user', t: 3 }]
  eq([bt.resumePoint(L, 0), bt.resumePoint(L, 3), bt.resumePoint(L, 7), bt.resumePoint([{ role: 'user' }, { role: 'assistant' }, { role: 'user' }], 2), bt.resumePoint([...L.slice(0, 3), { role: 'system', cut: true }, { role: 'user' }], 4)], [{ fresh: true }, { sid: 's1', at: 'u1' }, { sid: 's1', at: 'u2' }, null, { fresh: true }])
  assert.ok(bt.digest([{ role: 'user', text: 'Hi' }, { role: 'tool', text: 'ls' }, { role: 'assistant', text: 'Yo' }]).includes('User: Hi\n\nYou: Yo')); eq(bt.digest([]), ''); assert.ok(!bt.digest([{ role: 'user', text: 'Old' }, { role: 'system', cut: true }, { role: 'user', text: 'New' }]).includes('Old'))
  eq(bt.parseIdeas('Sure: {"ideas":[{"title":"A","prompt":"do a"},{"title":"no prompt"}]}').map(x => x.title), ['A']); eq([bt.parseIdeas('none'), bt.parseIdeas('{"ideas":[]}')], [null, []])
  assert.ok(bt.noteText([{ file: 'a.js', from: 3, to: 5, code: 'x', text: 'Rename' }]).includes('Lines: 3-5\n> x\nNote: Rename'))
  // command line: tools without asking, a session forked at a message
  const x = core.command({ engine: 'claude', workspace: '/tmp', permission: 'safe', sessionId: 's1', fork: { at: 'u1' } }, 'hi', { mcp: '{"x":1}', tools: true }).args
  assert.ok(x.join(' ').endsWith('--resume s1 --fork-session --resume-session-at u1') && x[x.indexOf('--append-system-prompt') + 1] === core.BEE_TOOLS_SYS && x[x.indexOf('--allowedTools') + 1].includes('mcp__hive__remember') && x.includes('--mcp-config'))
  // the parser keeps the id of a reply and reports a used-up plan
  const out = [], p = makeParser(e => out.push(e), () => {}, () => {})
  p.feed(JSON.stringify({ type: 'assistant', uuid: 'u9', message: { id: 'm', content: [{ type: 'text', text: 'Hello' }] } }) + '\n' + JSON.stringify({ type: 'rate_limit_event', rate_limit_info: { status: 'rejected', resetsAt: 1798767600 } }) + '\n' + JSON.stringify({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed' } }) + '\n')
  eq([out.find(e => e.role === 'assistant').uid, out.filter(e => e.role === 'limit').map(e => e.until)], ['u9', [1798767600000]])
  eq([0, 1].map(k => { const o = []; makeParser(e => o.push(e), () => {}, () => {}).feed(JSON.stringify({ type: 'assistant', message: { id: 'm', content: [{ type: 'tool_use', id: 't', ...[{ name: 'mcp__hive__ask_user', input: { question: 'Blue?' } }, { name: 'mcp__x__y', input: { query: 'q' } }][k] }] } }) + '\n'); return [o[0].name, o[0].text] }), [['Ask you', 'Ask you: Blue?'], ['mcp__x__y', 'mcp__x__y(q)']])
  // memory written while working: added, said again, taken out, brought back, never what the user struck out
  const Y = require('./layers'), l = Y.empty(), n1 = Y.note(l, { text: 'Posts go out at 9 pm.', bee: 'a' }, T)
  eq([n1.op, Y.note(l, { text: 'posts go out at 9 pm' }, T).op, l.obs.length], ['add', 'again', 1])
  eq([Y.find(l, 'Posts go out at 9 pm').id, Y.find(l, 'Something else entirely')], [n1.id, null])
  assert.ok(Y.drop(l, n1.id, T, 'x') && l.obs[0].state === 'replaced' && Y.restore(l, n1.id) && l.obs[0].state !== 'replaced')
  Y.reject(l, n1.id, T); eq(Y.note(l, { text: 'Posts go out at 9 pm' }, T).op, 'wrong')
  const l2 = Y.empty(), n2 = Y.note(l2, { text: 'One' }, T); Y.erase(l2, n2.id); eq([l2.obs, l2.facts], [[], []])
}
{ // the order of the sidebar: folders, pins, bees and groups
  const Side = require('./side'), item = (key, t, hot) => ({ key, name: key.slice(2), t, hot }), items = [item('b:a', 1), item('b:b', 3), item('r:c', 2), item('b:d', 0, true)], keys = l => { const r = Side.arrange(l, items), k = x => (x.kids ? [x.key, x.kids.map(y => y.key)] : x.key); return [r.pinned.map(k), r.list.map(k)] }
  let l = Side.clean(null); eq(l, { sort: 'recent', folders: [], order: [], pins: [] }); eq(keys(l), [[], ['b:d', 'b:b', 'r:c', 'b:a']])      // the ones at work first, then the latest
  eq(keys({ ...l, sort: 'name' })[1], ['b:a', 'b:b', 'r:c', 'b:d'])
  l = Side.add(l, 'f1', { name: 'Shop' }, ['b:a', 'r:c']); eq(keys(l), [[], [['f:f1', ['r:c', 'b:a']], 'b:d', 'b:b']]); eq([Side.folderOf(l, 'b:a').name, Side.folderOf(l, 'b:b'), Side.taken(l, ' shop '), Side.taken(l, 'shop', 'f1')], ['Shop', undefined, true, false])
  const m = Side.move(l, 'b:b', { by: 'b:a', folder: 'f1' }, Side.arrange(l, items)); eq([m.sort, keys(m)], ['manual', [[], [['f:f1', ['r:c', 'b:b', 'b:a']], 'b:d']]])      // a place of its own: from here on the order is the user's
  eq(keys(Side.move(m, 'b:b', { by: 'b:d', after: true }, Side.arrange(m, items)))[1], [['f:f1', ['r:c', 'b:a']], 'b:d', 'b:b']); eq(Side.move(l, 'f:f1', { folder: 'f1' }), l); eq(Side.move(l, 'b:a', { folder: 'gone' }), l)
  const p = Side.pin(l, 'b:a', true); eq(keys(p), [['b:a'], [['f:f1', ['r:c']], 'b:d', 'b:b']]); eq(keys(Side.pin(p, 'b:a', false)), keys(l)); eq(keys(Side.drop(p, 'f1')), [['b:a'], ['b:d', 'b:b', 'r:c']])
  eq(Side.drop(m, 'f1').order.slice(0, 3), ['r:c', 'b:b', 'b:a'])      // what was in a folder takes its place
  eq(Side.clean({ sort: 'x', folders: [{ id: 'f1', name: ' A ', color: 'red', keys: ['b:a', 'b:a', 'b:gone', 7] }, { id: 'f1', name: 'B' }, { id: 'f2', name: 'C', keys: ['b:a', 'b:b'] }, { id: '../x', name: 'D' }, { id: 'f3' }], order: ['f:f1', 'f:f9', 'b:a', 'b:d'], pins: ['b:gone', 'f:f2'] }, k => k !== 'b:gone'),
    { sort: 'recent', folders: [{ id: 'f1', name: 'A', icon: 'layers', color: '', keys: ['b:a'] }, { id: 'f2', name: 'C', icon: 'layers', color: '', keys: ['b:b'] }], order: ['f:f1', 'b:d'], pins: ['f:f2'] })      // whatever was saved, it holds together
}
{ // chats: what is the bee's and what is its own, and which ones the sidebar shows
  const bee = { id: 'c1', name: 'Mochi', model: 'opus', workspace: '/w', sessionId: 's', tail: ['x'], status: 'running', queue: [1] }
  const c = common.asChat(bee, { id: 'c2', bee: 'c1', kind: 'chat', title: 'Side' })
  eq([c.name, c.model, c.workspace, c.sessionId, c.tail, c.queue, c.status], ['Mochi', 'opus', '/w', undefined, undefined, undefined, 'idle'])
  bee.name = 'Pip'; eq([c.name, JSON.parse(JSON.stringify(c))], ['Pip', { id: 'c2', bee: 'c1', kind: 'chat', title: 'Side' }])
  const now = Date.now(), k = (id, ago, more) => ({ id, kind: 'chat', status: 'idle', lastEndAt: now - ago * 3600000, ...more })
  const r = common.chatRows([k('old1', 50), k('old2', 60), k('new', 1), k('run', 0, { status: 'running' }), k('ask', 70, { asks: [1] }), k('auto', 1, { kind: 'auto' }), k('tab', 90)], ['tab'])
  eq([r.rows.map(x => x.id), r.older.map(x => x.id)], [['ask', 'run', 'new', 'tab'], ['auto', 'old1', 'old2']])
  eq([common.titleFrom('## Fix the *login* page\nmore'), common.titleFrom('x'.repeat(60)).length], ['Fix the login page', 48])
}
{ // desk: tasks, automations, questions, asking and handing over, looking around, going back, workspaces
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'desk-'))), dir = path.join(root, 'shop'), logs = path.join(root, 'logs'), { asChat } = common
  fs.mkdirSync(dir); fs.mkdirSync(logs)
  const g = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  g('init', '-b', 'main'); g('config', 'user.email', 't@t'); g('config', 'user.name', 't'); fs.writeFileSync(path.join(dir, 'a.txt'), 'one\n'); g('add', '.'); g('commit', '-m', 'first')
  const bee = (id, name, permission = 'full') => ({ id, name, task: 'shop', engine: 'claude', workspace: dir, permission, status: 'idle', schedule: { mode: 'manual' }, model: '' })
  const S = { agents: [bee('b1', 'Mochi', 'safe'), bee('b2', 'Pip')], chats: [], autos: [], tasks: [], ideas: [], spaces: [], projects: [{ id: 'p1', path: dir, name: 'shop', setup: 'touch ready' }], settings: {}, feed: [] }
  const ran = [], busy = new Set(), fed = [], settled = [], L = require('./layers')
  const logFile = id => path.join(logs, id + '.jsonl'), readLog = id => { try { return fs.readFileSync(logFile(id), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) } catch { return [] } }
  const beeFor = a => (a.bee ? S.agents.find(b => b.id === a.bee) : a), anyId = id => [...S.agents, ...S.chats].find(x => x.id === id)
  let nChat = 0
  const h = { get state() { return S }, byId: id => S.agents.find(a => a.id === id), anyId, beeFor, asChat, chatsOf: b => S.chats.filter(c => c.bee === b.id), runners: () => [...S.agents, ...S.chats], alive: a => !!anyId(a.id), logFile, readLog,
    run: (a, prompt, why, meta = {}) => { ran.push({ id: a.id, prompt, why, meta }); a.status = 'running'; a.ctx = { why, auto: meta.auto, autoRun: meta.autoRun }; busy.add(a.id) }, actions: { run: (a, p) => ran.push({ id: a.id, prompt: p, why: 'chat', meta: {} }), stop: a => { busy.delete(a.id); a.status = 'stopped'; a.queue = []; delete a.limit } },
    log: (a, e) => fs.appendFileSync(logFile(a.id), JSON.stringify({ t: Date.now(), ...e }) + '\n'), note: () => {}, idxFile: (a, x = '') => path.join(logs, a.id + x + '.idx'), event: (a, text, kind) => fed.push([a.id, text, kind]), push: () => {}, save: () => {}, send: () => {}, say: () => {}, noteChanges: () => {}, drainFolder: () => {},
    newChat: (b, f) => { const c = asChat(b, { id: 'c' + ++nChat, bee: b.id, kind: 'chat', createdAt: Date.now(), ...f }); S.chats.push(c); return c }, chatDelete: c => { S.chats = S.chats.filter(x => x !== c) }, wsRoot: () => root,
    layerOf: (r, k) => L.load(r, k) || L.empty(), layerWrite: (r, k, l) => L.save(r, k, l), today: () => '2026-12-31', settleOwed: a => settled.push(a.id), overBudget: () => false, parseSchedule: s => s, needProject: id => S.projects.find(p => p.id === id), dirOf: a => a.workspace, busy: id => busy.has(id), untidy() {}, dirBusy: () => false, spare: c => !busy.has(c.id) && !c.pin, newStart: c => { c.sessionId = undefined; c.carry = 'told' }, viewing: () => '',
    pexec: async (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }), shell: async (cmd, cwd) => { try { return { code: 0, out: execFileSync('/bin/sh', ['-c', cmd], { cwd, encoding: 'utf8' }) } } catch (e) { return { code: e.status || 1, out: '' } } } }
  const desk = require('./desk')(h), [A, B] = S.agents, end = (c, last, clean = true, more = {}) => { busy.delete(c.id); c.status = clean ? 'idle' : 'error'; return desk.after(c, { clean, reply: last, last, err: clean ? '' : last, ms: 5, ...more }) }
  const tool = (a, n, x, close = () => {}) => desk.tool(a, n, x, close)
  const tests = async () => {
    // memory
    assert.ok((await tool(A, 'remember', { text: 'Tests run with jest' })).text.startsWith('Saved')); await assert.rejects(tool(A, 'remember', { text: 'The api key: abc123def456' }), /key or a password/)
    desk.memUndo(A, 'b1', L.load(root, 'b1').obs[0].id, 'add'); eq(L.load(root, 'b1').obs, [])
    // tasks
    const id = (await tool(A, 'task', { op: 'add', text: 'Write docs' })).text.match(/t[0-9a-f]+/)[0]
    await tool(A, 'task', { op: 'update', id, status: 'done' }); assert.ok(S.tasks[0].status === 'done' && S.tasks[0].doneAt); await assert.rejects(tool(B, 'task', { op: 'update', id, status: 'todo' }), /No task with that id/)
    // automations: a bee cannot set the shell check, nor change anything while planning
    await tool(A, 'automation', { op: 'create', name: 'Look', prompt: 'Look', when: 'daily 09:00', precheck: 'rm -rf /' }); eq([S.autos[0].precheck, S.autos[0].by, S.autos[0].bee], ['', 'Mochi', 'b1'])
    await assert.rejects(tool({ ...A, permission: 'plan' }, 'automation', { op: 'create', prompt: 'x', when: 'daily 09:00' }), /planning/)
    const x = S.autos[0]; await desk.autoRun(x, {}); const c1 = S.chats[0]
    eq([c1.kind, c1.auto, x.runs[0].st, ran.pop().why], ['auto', x.id, 'running', 'schedule']); await desk.autoRun(x, {}); eq(x.runs[0].st, 'skipped')
    assert.ok(end(c1, 'NO_REPLY')); eq([x.runs[1].st, c1.quiet], ['quiet', true])
    x.precheck = 'exit 1'; await desk.autoRun(x, {}); eq([x.runs[0].st, S.chats.length], ['skipped', 1])
    x.precheck = ''; x.lastSchedKey = ''; x.grace = 60; desk.autoTick(new Date('2027-01-05T15:00')); eq(x.runs[0].st, 'missed'); x.lastSchedKey = ''; desk.autoTick(new Date('2027-01-06T09:30')); eq(x.runs[0].st, 'running'); end(S.chats[1], 'ok')
    // the Mac was off over midnight: a run that is not too late still runs, and the clock going back starts nothing twice
    x.schedule = { mode: 'daily', time: '23:30' }; x.lastSchedKey = '2027-01-06 23:30'; desk.autoTick(new Date('2027-01-08T00:10')); eq([x.lastSchedKey, x.runs[0].st], ['2027-01-07 23:30', 'running']); end(S.chats[2], 'ok'); const had = x.runs.length; desk.autoTick(new Date('2027-01-07T20:00')); eq(x.runs.length, had); ran.length = 0
    // paused while its check ran, or started twice at once: not run
    x.precheck = 'true'; const p1 = desk.autoRun(x, {}); eq(desk.autoGoing(x), true); desk.autoSet(x.id, 'off'); await p1; eq([x.runs.length, ran.length], [had, 0]); desk.autoSet(x.id, 'on'); x.precheck = ''
    // set up in a chat with fewer rights than the bee: the runs have no more; not at all in work that came from another bee
    const low = h.newChat(B, { permission: 'safe' }); await tool(low, 'automation', { op: 'create', name: 'Capped', prompt: 'x', when: 'every 30' }); const cap = S.autos[S.autos.length - 1]
    await desk.autoRun(cap, {}); const cc = S.chats[S.chats.length - 1]; eq([cap.permission, cc.permission], ['safe', 'safe']); await assert.rejects(tool({ ...low, bee: 'b2', depth: 1 }, 'automation', { op: 'create', prompt: 'x', when: 'every 30' }), /came from another bee/)
    // a run whose chat is gone or was never started again does not block the next one; one that waits for a limit does
    B.permission = 'plan'; busy.clear(); await desk.autoRun(cap, { by: 'you' }); B.permission = 'full'; eq(S.chats.pop().permission, 'plan'); cap.runs.shift(); ran.length = 0      // the bee may do less by now: so may the runs
    cc.limit = { until: Date.now() + 1e6 }; busy.clear(); eq(desk.autoGoing(cap), true); cc.limit = { until: Date.now() - 1000 }; eq(desk.autoGoing(cap), false); cc.limit.auto = true; eq(desk.autoGoing(cap), true); delete cc.limit; eq(desk.autoGoing(cap), false); desk.over(cc, 'x'); eq(cap.runs[0].st, 'stopped')
    desk.autoSave({ id: cap.id, label: 'Capped', prompt: 'x', schedule: { mode: 'adhoc', at: '2026-01-01T09:00' }, on: false }); eq([Object.hasOwn(cap, 'permission'), cap.on], [false, false]); desk.autoSave({ id: cap.id, label: 'Capped', prompt: 'x', schedule: { mode: 'adhoc', at: '2099-01-01T09:00' } }); eq(cap.on, true); desk.autoSet(cap.id, 'remove'); ran.length = 0
    // a question to the user: the answer reaches the bee; the round ending first closes it
    const q = tool(A, 'ask_user', { question: 'Blue?', options: ['Yes', 'No'] }); desk.answer(A, A.asks[0].id, 'Yes'); eq([(await q).text, A.asks], ['The user answered: Yes', []])
    const q2 = tool(A, 'ask_user', { question: 'Red?' }); desk.closeAsks(A); assert.ok(/No answer/.test((await q2).text))
    // asking and handing over: never with more rights than the bee it comes from, and not in circles
    const a1 = tool(A, 'ask_bee', { bee: '@pip', question: 'Port?' }), c2 = S.chats[S.chats.length - 1]; eq([c2.kind, c2.bee, c2.permission], ['ask', 'b2', 'safe']); end(c2, '8080'); assert.ok((await a1).text.includes('8080'))
    await assert.rejects(tool(A, 'ask_bee', { bee: 'Mochi', question: 'x' }), /That is you/); await assert.rejects(tool(A, 'ask_bee', { bee: 'Nobody', question: 'x' }), /no bee called/); await assert.rejects(tool({ ...c2, bee: 'b2', depth: 2 }, 'hand_off', { bee: 'Mochi', task: 'x' }), /already came from another bee/)
    const a2 = tool(A, 'ask_bee', { bee: 'Pip', question: 'Again?' }), c3 = S.chats[S.chats.length - 1]; c3.limit = { until: Date.now() + 1e6 }; end(c3, 'limit', false); await assert.rejects(a2, /gave no answer/)      // it does not wait for hours
    await tool(A, 'hand_off', { bee: 'Pip', task: 'Ship it', report: true }); const c4 = S.chats[S.chats.length - 1]; end(c4, 'Shipped'); eq([ran[ran.length - 1].id, ran[ran.length - 1].prompt.includes('Shipped')], ['b1', true]); busy.clear()
    const run = h.run; h.run = (a, ...x) => { if (a.kind !== 'job') return run(a, ...x); a.status = 'error'; h.log(a, { role: 'error', text: 'No folder' }); desk.over(a, 'No folder') }; const nr = ran.length; await assert.rejects(tool(A, 'hand_off', { bee: 'Pip', task: 'Nope', report: true }), /could not start: No folder/); eq(ran.length, nr); h.run = run      // said at once, and once
    const a3 = tool(A, 'ask_bee', { bee: 'Pip', question: 'Gone?' }), c33 = S.chats[S.chats.length - 1]; h.chatDelete(c33); desk.over(c33, 'Its chat was deleted'); await assert.rejects(a3, /Its chat was deleted/); busy.clear()
    // looking around: read only, ideas in, the chat is gone, dismissed ones are remembered
    desk.look(B, 'you'); const c5 = S.chats[S.chats.length - 1]; eq([c5.kind, c5.permission], ['look', 'plan']); end(c5, '{"ideas":[{"title":"Add a test","prompt":"Write one"},{"title":"B","prompt":"b"}]}')
    eq([S.ideas.length, S.chats.includes(c5)], [2, false]); desk.ideaDo(S.ideas[0].id, 'task'); eq(S.tasks[S.tasks.length - 1].text, 'Add a test'); assert.ok(S.ideas[0].off)
    desk.look(B, 'you'); end(S.chats[S.chats.length - 1], 'I found nothing I can list'); desk.look(B); end(S.chats[S.chats.length - 1], 'offline', false); eq(S.ideas.length, 2); B.engine = 'dsh'; assert.throws(() => desk.look(B), /only read/); B.engine = 'claude'      // a look that fails keeps the ideas there are
    // a limit: goes on by itself with the same message
    const c6 = h.newChat(A, {}); eq(desk.limitHit(c6, 'Usage limit reached, try again in 1 minute', 0, { prompt: 'P', why: 'chat', meta: {} }), 'limit'); desk.tick(new Date(Date.now() + 30000)); eq(ran.filter(r => r.id === c6.id).length, 0); desk.tick(new Date(Date.now() + 90000)); eq(ran.filter(r => r.id === c6.id).map(r => r.prompt), ['P']); end(c6, 'ok'); eq(c6.limit, undefined)
    eq(desk.limitHit(c6, 'Something else', 0), ''); desk.limitHit(c6, 'usage limit reached', 0); desk.limitSet(c6, 'drop'); eq([c6.limit, settled], [undefined, [c6.id]])
    // going back: the files and the conversation, what is cut off is kept
    const c7 = h.newChat(A, { sessionId: 's1' }), sha = await core.snapshotAsync(dir, h.idxFile(c7, '-r'))
    for (const e of [{ role: 'user', text: 'one', t: 1 }, { role: 'assistant', text: 'ok', uid: 'u1', t: 2 }, { role: 'run', sid: 's1', t: 3 }, { role: 'user', text: 'two', t: 4 }, { role: 'snap', of: 4, sha, dir, t: 4 }, { role: 'assistant', text: 'did', uid: 'u2', t: 5 }, { role: 'run', sid: 's1', t: 6 }]) h.log(c7, e)
    fs.writeFileSync(path.join(dir, 'a.txt'), 'two\n'); fs.mkdirSync(path.join(dir, 'n')); fs.writeFileSync(path.join(dir, 'n/new.txt'), 'x')
    const sub = path.join(dir, 'sub'); fs.mkdirSync(sub); for (const a of [['init'], ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--allow-empty', '-m', 'x']]) execFileSync('git', a, { cwd: sub, stdio: 'ignore' })      // a repo of its own inside it is left alone
    eq(desk.rewindInfo(c7, 4), { exact: true, files: [{ st: 'M', file: 'a.txt' }, { st: 'A', file: 'n/new.txt' }], text: 'two' })
    const c70 = h.newChat(A, {}); for (const e of [{ role: 'user', text: 'one', t: 1 }, { role: 'snap', of: 1, sha, dir: '/elsewhere', t: 1 }]) h.log(c70, e)          // made in a folder the chat is not in any more
    eq(desk.rewindInfo(c70, 1).files, null); assert.throws(() => desk.rewind(c70, 1, { files: true }), /not kept/); h.chatDelete(c70)
    { const r = path.join(root, 'ign'), put = (f, s) => fs.writeFileSync(path.join(r, f), s), ix = path.join(root, 'ign.idx'); fs.mkdirSync(r); execFileSync('git', ['init'], { cwd: r, stdio: 'ignore' }); put('.env', 'old'); const s0 = core.snapshot(r, ix); put('.gitignore', '.env'); put('.env', 'new')          // ignored since: no copy is kept of it, so it stays
      eq(core.changedSince(r, s0, ix).map(x => x.file), ['.gitignore']); core.restoreTo(r, s0, core.snapshot(r, ix), ix); eq([fs.readFileSync(path.join(r, '.env'), 'utf8'), fs.existsSync(path.join(r, '.gitignore'))], ['new', false]) }
    const n = S.chats.length; eq(desk.rewind(c7, 4, { files: true, chat: true }), { text: 'two' })
    assert.ok(fs.existsSync(path.join(sub, '.git'))); fs.rmSync(sub, { recursive: true }); eq([fs.readFileSync(path.join(dir, 'a.txt'), 'utf8'), fs.existsSync(path.join(dir, 'n')), g('status', '--porcelain'), c7.sessionId, c7.fork, S.chats.length], ['one\n', false, '', 's1', { at: 'u1' }, n + 1])
    eq([readLog(c7.id).filter(e => e.role === 'user').map(e => e.text), readLog(S.chats[n].id).length, readLog(S.chats[n].id).filter(e => !e.copy).map(e => e.role)], [['one'], 7, ['user', 'snap', 'assistant', 'run']])
    const f = desk.fork(c7, 0), c8 = anyId(f.id); eq([c8.sessionId, c8.fork, c8.title, readLog(c8.id).filter(e => !e.copy).length], ['s1', { at: 'u1' }, 'Chat (fork)', 1])
    c7.permission = 'plan'; eq([anyId(desk.fork(c7, 0).id).permission, Object.hasOwn(c8, 'permission')], ['plan', false]); delete c7.permission      // a copy may do no more than the chat it is made from
    await assert.rejects(core.snapshotAsync((fs.writeFileSync(path.join(dir, 'big.bin'), 'x'.repeat(5000)), dir), h.idxFile(c7, '-r'), 1000), /Too much/); fs.rmSync(path.join(dir, 'big.bin'))
    // a workspace: a branch in a folder of its own, set up, and removed with its branch kept
    const w = await desk.spaceNew({ project: 'p1', name: 'Dark mode', bee: 'b1', first: 'Start' }), sp = S.spaces[0], c9 = anyId(w.chat); await new Promise(r => setTimeout(r, 50))
    eq([sp.branch, sp.base, fs.existsSync(path.join(sp.path, 'a.txt')), fs.existsSync(path.join(sp.path, 'ready')), c9.workspace, ran[ran.length - 1].prompt], ['dark-mode', 'main', true, true, sp.path, 'Start'])
    eq(desk.spaceInfo(sp.id), { dirty: true, ahead: 0 }); assert.throws(() => desk.spaceRemove(sp.id), /working in it/); busy.clear(); c9.limit = { until: Date.now() + 1e6, auto: true }; desk.spaceRemove(sp.id); eq([c9.limit, c9.status, c9.carry], [undefined, 'stopped', 'told'])
    eq([fs.existsSync(sp.path), S.spaces, c9.workspace, g('branch', '--list', 'dark-mode').trim()], [false, [], dir, 'dark-mode']); await assert.rejects(desk.spaceNew({ project: 'p1', name: 'x', bee: 'b1', branch: '--bad' }), /branch name/)
    // a bee from another agent's folder
    fs.mkdirSync(path.join(root, 'other/skills/tea'), { recursive: true }); fs.writeFileSync(path.join(root, 'other/SOUL.md'), '# Teabot\nYou make tea.'); fs.writeFileSync(path.join(root, 'other/skills/tea/SKILL.md'), '---\nname: tea\n---\nx')
    const pk = desk.peek(path.join(root, 'other')); eq([pk.name, pk.from, pk.skills.map(s => s.name)], ['Teabot', 'SOUL.md', ['tea']])
    desk.gone(A); eq([S.autos.length, S.tasks.some(t => t.bee === 'b1')], [0, false])
    fs.rmSync(root, { recursive: true, force: true })
  }
  tests().then(() => console.log('ok'), e => { console.error(e); process.exit(1) })
}
