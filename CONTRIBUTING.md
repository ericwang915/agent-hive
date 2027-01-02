# Contributing

Thanks for taking a look. Bug reports, small fixes and new engine adapters are all welcome.

## Run it

```bash
npm install
npm start
npm test
```

`npm run dist` builds an ad-hoc signed `.zip` and `.dmg` into `dist/`; `npm run dist:signed` signs and notarizes them (needs `CSC_NAME` and `NOTARYTOOL_PROFILE`).

Set `HIVE_DATA=/some/dir` to use a throwaway state directory instead of your real one.

## How the code is laid out

The app is in `src/`; every file named below is there. There is no build step and no framework. The renderer is plain HTML, CSS and JS; the main process is one Electron file.

Logic that does not need Electron lives in `core.js`, `team.js`, `queen.js`, `garden.js`, `layers.js`, `side.js`, `beetools.js` and `desk.js` (which is handed what it needs from `main.js`), and is covered by `test.js`. If you change behaviour there, add or update a test. UI changes do not need tests, but please include a screenshot in the pull request.

The main window is `index.html`: `shell.css` is the frame around the pages and `style.css` the rest and the colours; `sidebar.js` draws the list, `bee.js` a bee's page, `pages.js` Activity, Tasks and Automations, `newbee.js` the first page and the new-bee dialog, `tips.js` the names that show when you point at an icon, and `app.js` everything else. A conversation is `chat.html` with `chat.css`, `chat.js` and `chatplus.js`, shown in a frame or in a window of its own. The scripts of a page share one scope, so a name at the top level can be used only once. Fonts are in `fonts/`.

| File | Role |
|---|---|
| `main.js` | Main process: state, processes, scheduling, relays, git, approvals, groups and Queen |
| `core.js` | Engines and their command lines, schedule keys, output parsers, git and worktree helpers |
| `team.js`, `queen.js` | The graph of a relay; Queen's tools and dispatch rules |
| `desk.js`, `beetools.js` | What goes on around the chats: automations, tasks, questions, going back, workspaces, pull requests; the tools a bee has for the app |
| `browser.js`, `browsertools.js`, `browserpane.js`, `webcli.js` | The built-in browser: its pages, its tools and what needs an OK, the panel, and the `hive-browser` command |
| `garden.js`, `skilluse.js`, `layers.js` | Skills and memory files; how often a skill is used and which could go; layered memory and the prompts of the night bees |
| `events.js`, `outputs.js`, `files.js`, `update.js` | Event triggers; what the bees made; the file browser; upgrades |
| `skinstore.js`, `skins/` | Skins that are installed later; the built-in characters, one WebP each, and `q.webp` for the Queen. `scripts/skins/cut_sheet.py` cuts a sheet of characters into them |
| `approve-mcp.js`, `hive-mcp.js` | Small MCP servers that call back into the app |
| `test.js` | Tests for everything that does not need Electron |

The pictures in the READMEs and on the website (`docs/`) come from a throwaway state directory. Please do not add one that shows your own projects.

The website is written by `python3 scripts/site/build.py`: the words of both languages are in that file, the looks in `site.css` beside it. Change those and run it; do not edit `docs/index.html` or `docs/zh/index.html` by hand. `card.html` there is the picture a shared link shows (`docs/social-preview.png`). What the app can do in full is in `docs/FEATURES.md` and `docs/FEATURES.zh-CN.md`.

## Adding an engine

An engine is an entry in `ENGINES` in `core.js`: a label, the command name, an optional model list, and an `args(agent, prompt, ctx)` function that returns the argument array. Arguments are always passed as an array, never through a shell.

If the CLI prints JSON lines, teach `makeParser` in `core.js` to read them and add a case to the parser tests. If it prints plain text, nothing else is needed: plain lines are shown as the reply.

## Pull requests

- Keep each pull request to one change.
- `npm test` must pass.
- Match the existing style: no semicolons, two-space indent, short comments that say why.
- UI copy is short and plain. No filler.

## Security

Please do not open a public issue for a security problem. Use GitHub's private vulnerability reporting on this repository instead.
