<p align="center"><img src="src/icon.png" width="96" alt="Agent Hive logo: a queen bee on a honeycomb"></p>
<h1 align="center">Agent Hive</h1>
<p align="center"><b>Claude Code writes. Codex reviews. Gemini tests.</b><br>
A free, open-source Mac app that turns the coding CLIs you already have into a team.<br>Each agent has a name, a job and a memory, hands its work to the next one, and keeps going while you are away.</p>
<p align="center">
  <a href="https://github.com/ericwang915/agent-hive/releases/latest/download/Agent-Hive-arm64.dmg"><b>Download for Apple silicon</b></a> · <a href="https://github.com/ericwang915/agent-hive/releases/latest/download/Agent-Hive-x64.dmg"><b>Intel</b></a> · <a href="https://ericwang915.github.io/agent-hive/">Website</a> · <a href="docs/FEATURES.md">All features</a> · <a href="#questions">Questions</a> · <a href="README.zh-CN.md">中文</a>
</p>
<p align="center">
  <a href="https://github.com/ericwang915/agent-hive/releases/latest"><img src="https://img.shields.io/github/v/release/ericwang915/agent-hive?label=release&color=F0A93B" alt="latest release"></a>
  <a href="https://github.com/ericwang915/agent-hive/releases"><img src="https://img.shields.io/github/downloads/ericwang915/agent-hive/total?label=downloads&color=F0A93B" alt="total downloads"></a>
  <a href="https://github.com/ericwang915/agent-hive/stargazers"><img src="https://img.shields.io/github/stars/ericwang915/agent-hive?label=stars&color=F0A93B" alt="GitHub stars"></a>
  <a href="https://github.com/ericwang915/agent-hive/actions/workflows/test.yml"><img src="https://github.com/ericwang915/agent-hive/actions/workflows/test.yml/badge.svg" alt="tests"></a>
  <img src="https://img.shields.io/badge/platform-macOS%2012%2B-lightgrey" alt="macOS 12 or later">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/demo-dark.webp"><img src="docs/shots/demo.webp" alt="Half a minute in Agent Hive: one message goes to Hazel, who writes the change on Claude Code. Buzz reviews it on Codex and sends it back with one problem. Hazel fixes it, Buzz approves, and Mochi runs the tests on Gemini"></picture></p>
<p align="center"><sub>The real app with a made-up shop; the agents' answers are scripted for the recording.</sub></p>

## Why a hive

- **A team, not a row of tabs.** Drag one agent onto another, and it takes over when that one is done. A reviewer sends the work back until it is right, across different CLIs.
- **They remember.** Say a thing once. Each agent, here a **bee**, keeps its own memory and skills, as Markdown files you can read and change.
- **They go on without you.** At a time, on a new commit, a pull request or a failed check. A daily limit keeps the cost in hand.
- **Your plans, your Mac.** It runs the CLIs you are signed in to, with a Claude, ChatGPT or other plan. No account, no server, no telemetry, and no API key to give away.

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/ericwang915/agent-hive/main/install.sh | bash
```

Or `brew install --cask ericwang915/tap/agent-hive`, or the disk image for [Apple silicon](https://github.com/ericwang915/agent-hive/releases/latest/download/Agent-Hive-arm64.dmg) or [Intel](https://github.com/ericwang915/agent-hive/releases/latest/download/Agent-Hive-x64.dmg). Signed and notarized by Apple, for macOS 12 or later.

**Your first five minutes**

1. Open the app. It shows which coding CLIs it found on your Mac, and how to get one if there is none.
2. **Open a project**, choose its folder, and chat with Claude Code, Codex or any other CLI in it. You need no bee for that.
3. **Make a bee** when you want an agent that is there again tomorrow: a name, a line about its job, or one of the ready-made ones.
4. **Drag a second bee onto it** and choose what it does then, such as reviewing. Write one message and watch them work.

<details>
<summary><b>Works with</b> Claude Code, Codex, Gemini CLI, Cursor Agent, Antigravity, Grok CLI, DeepSeek Harness, Hermes, OpenClaw, and any command that takes a prompt</summary>

| CLI | Command |
|---|---|
| [Claude Code](https://docs.claude.com/en/docs/claude-code) | `claude` |
| [Codex](docs/CLIS.md#codex-cli) | `codex` |
| [Gemini CLI](docs/CLIS.md#gemini-cli) | `gemini` |
| Cursor Agent | `agent` or `cursor-agent` |
| Antigravity | `agy` |
| Grok CLI | `grok` |
| DeepSeek Harness | `dsh` |
| [Hermes](https://github.com/NousResearch/hermes-agent) | `hermes` |
| [OpenClaw](https://docs.openclaw.ai) | `openclaw`, with its Gateway running |
| Anything else that takes a prompt | your own command line, with `{prompt}` in it |

[How each one is installed and run, and what it may do →](docs/CLIS.md)

`git` is used for diffs, branches and going back; the GitHub CLI (`gh`) is optional, for pull requests and issues.

</details>

## What it does

<table>
<tr>
<td width="42%" valign="middle">

### Teams that check their own work

Chain bees by dragging one onto another. They can work in parallel, merge their results, and review each other for up to three rounds. "Only when the tests fail" is a condition you can just write down.

[More →](docs/FEATURES.md#teams-that-check-their-own-work)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-hive-dark.webp"><img src="docs/shots/rm-hive.webp" alt="The honeycomb: a squad of three, where Buzz reviews the work of Hazel and Mochi comes after"></picture></td>
</tr>
<tr>
<td width="42%" valign="middle">

### Queen, a lead for all of them

Tell Queen what you want. She picks the bees, hands out the work and sums it up. Or open a group with bees on Claude Code, Codex and Gemini, and mention the ones you want.

[More →](docs/FEATURES.md#queen-a-lead-for-the-whole-group)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-group-dark.webp"><img src="docs/shots/rm-group.webp" alt="A group chat in which Queen sums up what two bees found"></picture></td>
</tr>
<tr>
<td width="42%" valign="middle">

### From an issue to a merged pull request

Every piece of work can have a branch and a folder of its own. Write notes on the lines of a diff, commit, push, open the pull request, and hand a failed check back to the bee.

[More →](docs/FEATURES.md#from-a-branch-to-a-merged-pull-request)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-changes-dark.webp"><img src="docs/shots/rm-changes.webp" alt="The Changes tab: a diff with the changed files and the commit box beside it"></picture></td>
</tr>
<tr>
<td width="42%" valign="middle">

### A browser you both can see

A bee opens what it built, clicks through it and reads the errors. It asks before it pays, sends or deletes, and hands you the browser to sign in.

[More →](docs/FEATURES.md#a-browser-of-its-own)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-browser-dark.webp"><img src="docs/shots/rm-browser.webp" alt="A chat with the page under test open in the browser beside it"></picture></td>
</tr>
<tr>
<td width="42%" valign="middle">

### Work that goes on without you

Schedules, new commits, GitHub events, or another bee that is done. Runs with nothing to say stay quiet, and what is left of your plans stands at the bottom of the window.

[More →](docs/FEATURES.md#work-that-goes-on-without-you)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-autos-dark.webp"><img src="docs/shots/rm-autos.webp" alt="The Automations page"></picture></td>
</tr>
<tr>
<td width="42%" valign="middle">

### It remembers, and spends less

Overnight, the chats of the day become memory, and steps that worked become skills. Skills nobody uses are pointed out. Long chats are summed up before they get expensive.

[More →](docs/FEATURES.md#it-remembers-and-spends-less)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-memory-dark.webp"><img src="docs/shots/rm-memory.webp" alt="What a bee has learned, line by line"></picture></td>
</tr>
<tr>
<td width="42%" valign="middle">

### Wikis they can look things up in

Add links, notes and files. The Librarian turns them into short pages that link to each other and name their sources, and the bees answer from them.

[More →](docs/FEATURES.md#wikis-they-can-look-things-up-in)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-wiki-dark.webp"><img src="docs/shots/rm-wiki.webp" alt="A wiki with its pages in a list and a graph of how they are linked"></picture></td>
</tr>
</table>

Also: several chats with one bee, going back to an earlier message with the files as they were, switching the CLI in the middle of a chat, a terminal and a file editor, and [30 colour themes](docs/FEATURES.md#a-look-of-your-own). [All features →](docs/FEATURES.md)

<p align="center"><img src="docs/skins.svg" width="860" alt="Five rows of nine characters: bees on top, then maids and butlers, witches and wizards, cats and dogs, and animals, sea creatures and robots"></p>
<p align="center"><i>No two agents look alike: ten sets with 288 characters.</i></p>

## Safety and privacy

- Bees run real commands on your Mac, with the permission you choose: plan only, ask every time, or [Auto](https://code.claude.com/docs/en/permission-modes), where Claude checks each step itself (these three with Claude Code), edit files freely, or allow all. Hermes only asks about commands it finds dangerous. OpenClaw goes by the rules set in OpenClaw itself, and Agent Hive cannot hold it back. Use "Allow all" only in folders you trust.
- Agent Hive has no server and no telemetry. On its own it only asks GitHub for new releases, and it opens the links you or a bee add to a wiki. Search by meaning is downloaded once if you turn it on, and then works without the net. Passages that fit go to the bee with your message, and so to the provider of its CLI. The CLIs talk to their own providers, as they do in your terminal.
- It listens on `127.0.0.1` only, on a random port behind a token that changes with each start.
- State is in `~/Library/Application Support/Agent Hive/`; memory, skills, wikis and the bees' folders are in `~/AgentHive/`. Who can use a wiki is a matter of order, not of secrecy: a bee that may run commands can read any file you can, so keep no passwords in one.

## How it compares

As of January 2027, going by what each project says about itself.

| Tool | Built around | Runs on | License |
|---|---|---|---|
| **Agent Hive** | A standing team: each agent has a name, a memory and a place in a chain that checks its own work | macOS | MIT |
| [Orca](https://github.com/stablyai/orca) | A fleet of agents across worktrees, remote machines and your phone | macOS, Windows, Linux, mobile | MIT |
| [Conductor](https://www.conductor.build) | Parallel workspaces for Claude Code, Codex and Cursor, each with its own branch; also in the cloud | macOS | Proprietary |
| [Paradev](https://github.com/ParadevAI/Paradev) | Parallel workspaces, on your machine, in the cloud or on a remote one | macOS, Linux, mobile | MIT |
| [Claude Squad](https://github.com/smtg-ai/claude-squad) | Many agents in one terminal, each with its own git workspace | Terminal | AGPL-3.0 |

Need Windows, Linux or your phone? Take Orca. Want agents that know you, have a job and hand work to each other? That is what this one is for.

## Questions

**Is it free?** Yes, under the MIT license. You pay only for the CLIs you already use.

**Do I need an API key?** No. If a CLI works in your terminal, it works here, with the same login and limits: Claude Pro or Max, ChatGPT Plus, or an API key you set up there.

**Does my code leave my machine?** Not through Agent Hive. Each CLI sends what it always sends to its own provider.

**Can I bring an agent I already have?** Yes. The **+** next to Bees imports a folder with a `SOUL.md`, `AGENTS.md` or `CLAUDE.md`, its memory and its skills. The folder is only read.

**How do I update?** An Upgrade button appears in the sidebar. Settings can also do it for you once no bee is working.

**Windows or Linux?** Not yet.

## Help build it

```bash
git clone https://github.com/ericwang915/agent-hive.git
cd agent-hive
npm install
npm start
```

Plain HTML, CSS and JavaScript on Electron: no framework and no build step. [CONTRIBUTING.md](CONTRIBUTING.md) explains how the code is laid out and how to add a CLI, which is often a few lines. Ideas and questions are welcome in [Discussions](https://github.com/ericwang915/agent-hive/discussions), bugs in [Issues](https://github.com/ericwang915/agent-hive/issues).

If Agent Hive is useful to you, a ⭐ helps other people find it.

## License

[MIT](LICENSE)
