# The coding CLIs, and how Agent Hive runs them

[Back to the README](../README.md) · [中文](CLIS.zh-CN.md)

Agent Hive starts the CLI you have installed, in the folder of the bee, with your own login and settings. It never reads your sign-in. This page says which command that is, so you know what runs on your Mac.

| CLI | Install | What runs |
|---|---|---|
| Claude Code | `curl -fsSL https://claude.ai/install.sh \| bash` | `claude -p … --output-format stream-json` |
| [Codex CLI](#codex-cli) | `npm install -g @openai/codex` | `codex exec --json …` |
| [Gemini CLI](#gemini-cli) | `npm install -g @google/gemini-cli` | `gemini -p … -o stream-json` |
| Cursor Agent | `curl https://cursor.com/install -fsS \| bash` | `cursor-agent -p … --output-format stream-json` |
| Antigravity | [its own guide](https://antigravity.google/docs/getting-started?tab=cli) | `agy -p … --output-format stream-json` |
| DeepSeek Harness | `npm install -g @deepseek-ai/dsh` | `dsh --profile headless --json …` |
| Hermes | [its own guide](https://github.com/NousResearch/hermes-agent) | `hermes acp` |
| OpenClaw | `npm install -g openclaw@latest` | `openclaw acp`, with its Gateway running |

## What each may do

| Permission | Claude Code | Hermes | Codex, Gemini, Cursor, Antigravity, DeepSeek |
|---|---|---|---|
| Plan: reads and proposes, changes nothing | yes | | |
| Ask: waits for your OK | yes | yes | |
| Auto-edit: edits files, the rest by the rules of the CLI | yes | yes | yes |
| Auto: Claude Code checks each step itself | yes | | |
| Allow all: never asks | yes | yes | yes |

Hermes only asks about commands it finds dangerous. OpenClaw follows the rules set in its own Gateway, and Grok CLI and commands of your own follow theirs: Agent Hive cannot hold them back.

## Codex CLI

1. Install it with `npm install -g @openai/codex`, and sign in once in Terminal with `codex login`.
2. In Agent Hive, choose **Codex** when you make a bee, or in the model menu of a chat.

A round of a Codex bee is one call like this:

```bash
codex exec --json --skip-git-repo-check -m gpt-5.3-codex -c model_reasoning_effort="high" -s workspace-write resume <session> "<your message>"
```

- **The model and how hard it thinks** come from the menu under the chat. Without a choice, `-m` and `-c` are left out and your `~/.codex/config.toml` decides.
- **Auto-edit** is the sandbox `workspace-write`. **Allow all** is `--dangerously-bypass-approvals-and-sandbox`, so use it only in folders you trust. A bee that only looks around for ideas runs `read-only`.
- **Each chat goes on** in its own Codex session, with `resume`.
- **What is left of your plan** is in the line along the bottom. It comes from `codex app-server`.

### Codex as the reviewer

Make one bee on Claude Code and one on Codex, drag the second onto the first, and choose that it reviews. When the first is done, Codex gets what it did. It approves, or sends the work back with what to change, for at most three rounds. The other way round works as well.

## Gemini CLI

1. Install it with `npm install -g @google/gemini-cli`, and run `gemini` once in Terminal to sign in.
2. Choose **Gemini** when you make a bee, or in the model menu of a chat.

A round is one call of `gemini -p "<your message>" -o stream-json -m <model> --approval-mode=auto_edit`, with `--resume <session>` once the chat has begun. **Allow all** is `--yolo`. A bee that only looks around runs with `--approval-mode=plan`.

## Any other command

Choose **Custom command** and write the command line with `{prompt}` in it, for example `grok -p {prompt}`. What it prints is the answer.
