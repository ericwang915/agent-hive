# 支持的编程 CLI，以及 Agent Hive 怎么运行它们

[返回 README](../README.zh-CN.md) · [English](CLIS.md)

Agent Hive 启动的是你自己装好的 CLI，在蜜蜂的文件夹里运行，用你自己的登录和设置，不读取登录凭据。下面写明实际运行的命令。

| CLI | 安装 | 运行的命令 |
|---|---|---|
| Claude Code | `curl -fsSL https://claude.ai/install.sh \| bash` | `claude -p … --output-format stream-json` |
| [Codex CLI](#codex-cli) | `npm install -g @openai/codex` | `codex exec --json …` |
| [Gemini CLI](#gemini-cli) | `npm install -g @google/gemini-cli` | `gemini -p … -o stream-json` |
| Cursor Agent | `curl https://cursor.com/install -fsS \| bash` | `cursor-agent -p … --output-format stream-json` |
| Antigravity | [官方说明](https://antigravity.google/docs/getting-started?tab=cli) | `agy -p … --output-format stream-json` |
| DeepSeek Harness | `npm install -g @deepseek-ai/dsh` | `dsh --profile headless --json …` |
| Hermes | [官方说明](https://github.com/NousResearch/hermes-agent) | `hermes acp` |
| OpenClaw | `npm install -g openclaw@latest` | `openclaw acp`，需要它的 Gateway 在运行 |

## 各自能设哪些权限

| 权限 | Claude Code | Hermes | Codex、Gemini、Cursor、Antigravity、DeepSeek |
|---|---|---|---|
| Plan：只读，给出计划，不改任何东西 | 有 | | |
| Ask：每一步等你同意 | 有 | 有 | |
| Auto-edit：自由改文件，其余按 CLI 自己的规则 | 有 | 有 | 有 |
| Auto：由 Claude Code 自己把关每一步 | 有 | | |
| Allow all：从不询问 | 有 | 有 | 有 |

Hermes 只对它认为危险的命令提问。OpenClaw 按它自己 Gateway 里设定的规则执行，Grok CLI 和你自己写的命令也按各自的规则执行，Agent Hive 管不住它们。

## Codex CLI

1. 用 `npm install -g @openai/codex` 安装，在终端里运行一次 `codex login` 登录。
2. 在 Agent Hive 里新建蜜蜂时选 **Codex**，或在聊天的模型菜单里切换。

Codex 蜜蜂的一轮，就是一次这样的调用：

```bash
codex exec --json --skip-git-repo-check -m gpt-5.3-codex -c model_reasoning_effort="high" -s workspace-write resume <session> "<你的消息>"
```

- **模型和思考强度**来自聊天下方的菜单。没有选时不带 `-m` 和 `-c`，由你的 `~/.codex/config.toml` 决定。
- **Auto-edit** 对应沙箱 `workspace-write`；**Allow all** 对应 `--dangerously-bypass-approvals-and-sandbox`，只用在你信任的文件夹里。只是四处看看、找点子的蜜蜂用 `read-only`。
- **每个聊天**都在自己的 Codex 会话里用 `resume` 继续。
- **订阅还剩多少**显示在窗口最下面一行，来自 `codex app-server`。

### 让 Codex 做评审

做一只 Claude Code 蜜蜂和一只 Codex 蜜蜂，把第二只拖到第一只上，选择让它评审。第一只做完，Codex 会收到结果，要么通过，要么写明要改什么并退回，最多三轮。反过来也可以。

## Gemini CLI

1. 用 `npm install -g @google/gemini-cli` 安装，在终端里运行一次 `gemini` 登录。
2. 新建蜜蜂时选 **Gemini**，或在聊天的模型菜单里切换。

一轮就是一次 `gemini -p "<你的消息>" -o stream-json -m <model> --approval-mode=auto_edit`，聊天开始之后带上 `--resume <session>`。**Allow all** 对应 `--yolo`，只是四处看看的蜜蜂用 `--approval-mode=plan`。

## 其他命令

选 **Custom command**，写一行带 `{prompt}` 的命令，比如 `grok -p {prompt}`，它输出什么，回答就是什么。
