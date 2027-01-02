/* What a bee is doing, in words and with a honeycomb cell in a colour of its kind: for its chat (steps.js) and for the groups it is in (room.js) */

// The same tools under the names other CLIs give them
const ALIAS = {
  run_shell_command: 'Bash', run_command: 'Bash', shell: 'Bash', bash: 'Bash', read_file: 'Read', view_file: 'Read', read: 'Read', read_many_files: 'Read', write_file: 'Write', write_to_file: 'Write', write: 'Write',
  replace: 'Edit', edit: 'Edit', edit_file: 'Edit', replace_file_content: 'Edit', multi_replace_file_content: 'Edit', search_file_content: 'Grep', grep_search: 'Grep', grep: 'Grep', glob: 'Glob', find_by_name: 'Glob', list_directory: 'Glob', list_dir: 'Glob', ls: 'Glob',
  google_web_search: 'WebSearch', search_web: 'WebSearch', web_search: 'WebSearch', web_fetch: 'WebFetch', read_url_content: 'WebFetch',
}
// What a tool did, in words: [icon, while it goes on, once it is done, what several of them are counted as]
const DOING = {
  Bash: ['terminal', 'Running', 'Ran', 'command'], Read: ['doc', 'Reading', 'Read', 'file'], Write: ['edit', 'Writing', 'Wrote', 'edit'], Edit: ['edit', 'Editing', 'Edited', 'edit'], MultiEdit: ['edit', 'Editing', 'Edited', 'edit'], NotebookEdit: ['edit', 'Editing', 'Edited', 'edit'],
  Grep: ['search', 'Searching for', 'Searched for', 'search'], Glob: ['search', 'Looking for', 'Looked for', 'search'], ToolSearch: ['search', 'Looking for a tool', 'Looked for a tool', 'search'], WebSearch: ['globe', 'Searching the web for', 'Searched the web for', 'search'], WebFetch: ['globe', 'Reading', 'Read', 'page'],
  Skill: ['book', 'Using the skill', 'Used the skill', 'skill'],
  TodoWrite: ['checks', 'Updating its steps', 'Updated its steps', ''], TaskCreate: ['checks', 'Adding a step:', 'Added a step:', ''], TaskUpdate: ['checks', 'Updating its steps', 'Updated its steps', ''],
}
const COUNTS = { command: ['Ran', 'command'], file: ['read', 'file'], edit: ['edited', 'file'], page: ['read', 'page'], skill: ['used', 'skill'], tool: ['used', 'tool'] }
const TINT = { command: 'run', file: 'look', search: 'look', page: 'look', edit: 'edit', skill: 'tool', tool: 'tool', think: 'think', helper: 'help' }
const isHelper = e => /^(Agent|Task)$/.test(e.name || '')
const inputOf = e => (e.input && typeof e.input === 'object' ? e.input : {})

const cellOf = (kind, icon) => `<i class="cell c-${TINT[kind] || 'plan'}">${ICON[icon] || ICON.blocks}</i>`
// Several kinds of steps: a small honeycomb, a cell in the colour of each
const HEX = 'M0-4.3L3.72-2.15V2.15L0 4.3L-3.72 2.15V-2.15Z'
const combOf = kinds => { const k = [...new Set(kinds.map(x => TINT[x] || 'plan'))].slice(0, 3), c = [0, 1, 2].map(i => k[i % k.length]); return `<i class="cell comb"><svg width="20" height="20" viewBox="0 0 20 20">${[[5.4, 6.3], [14.6, 6.3], [10, 14.2]].map(([x, y], i) => `<path class="c-${c[i]}" transform="translate(${x} ${y})" d="${HEX}"/>`).join('')}</svg></i>` }
const OK1 = `<i class="ok1">${ICON.check}</i>`
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const capital = s => s.replace(/^./, c => c.toUpperCase())

function doing(e) {
  const i = inputOf(e), name = ALIAS[e.name] || e.name, d = DOING[name], first = String(e.desc || '').split('\n')[0].slice(0, 300), mcp = /^mcp__(.+)__(.+?)$/.exec(e.name || '')
  if (mcp) return { icon: 'blocks', now: 'Using', did: 'Used', kind: 'tool', what: `${mcp[2].replace(/_+/g, ' ')}`, more: mcp[1].replace(/^claude_ai_/, '').replace(/_+/g, ' ') }
  if (!d) return { icon: 'blocks', now: `${e.name}`, did: `${e.name}`, kind: 'tool', what: first }
  const path = i.file_path || i.notebook_path || i.absolute_path || i.AbsolutePath || i.TargetFile || (d[3] === 'file' && i.path), file = typeof path === 'string' && path
  if (name === 'Bash' && i.description) return { icon: d[0], now: '', did: '', kind: d[3], what: String(i.description).slice(0, 200) }          // said by the bee itself: "Run the tests"
  return { icon: d[0], now: d[1], did: d[2], kind: d[3], file, code: !file && /^(Bash|Grep|Glob)$/.test(name),
    what: /^(TodoWrite|TaskUpdate|ToolSearch)$/.test(name) ? '' : file ? file.slice(file.lastIndexOf('/') + 1) : name === 'TaskCreate' ? String(i.subject || '') : name === 'Skill' ? String(i.skill || i.name || first) : first }
}
const whatHtml = w => (w.what ? `${w.now ? ' ' : ''}<b class="${w.code ? 'mono' : ''}"${w.file ? ` data-fp="${esc(w.file)}"` : ''}>${esc(w.what)}</b>` : '') + (w.more ? ` · ${esc(w.more)}` : '')
