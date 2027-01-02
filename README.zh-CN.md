<p align="center"><img src="src/icon.png" width="96" alt="Agent Hive 标志：蜂巢上的蜂后"></p>
<h1 align="center">Agent Hive</h1>
<p align="center"><b>Claude Code 写，Codex 审，Gemini 测。</b><br>
免费、开源的 Mac 应用，把你已经装好的编程 CLI 组成一支团队。<br>每个 agent 有名字、有分工、有记忆，做完交给下一个，你不在的时候也照常干活。</p>
<p align="center">
  <a href="https://github.com/ericwang915/agent-hive/releases/latest/download/Agent-Hive-arm64.dmg"><b>下载 Apple 芯片版</b></a> · <a href="https://github.com/ericwang915/agent-hive/releases/latest/download/Agent-Hive-x64.dmg"><b>Intel 版</b></a> · <a href="https://ericwang915.github.io/agent-hive/zh/">官网</a> · <a href="docs/FEATURES.zh-CN.md">全部功能</a> · <a href="#常见问题">常见问题</a> · <a href="README.md">English</a>
</p>
<p align="center">
  <a href="https://github.com/ericwang915/agent-hive/releases/latest"><img src="https://img.shields.io/github/v/release/ericwang915/agent-hive?label=release&color=F0A93B" alt="最新版本"></a>
  <a href="https://github.com/ericwang915/agent-hive/releases"><img src="https://img.shields.io/github/downloads/ericwang915/agent-hive/total?label=downloads&color=F0A93B" alt="下载量"></a>
  <a href="https://github.com/ericwang915/agent-hive/stargazers"><img src="https://img.shields.io/github/stars/ericwang915/agent-hive?label=stars&color=F0A93B" alt="GitHub stars"></a>
  <a href="https://github.com/ericwang915/agent-hive/actions/workflows/test.yml"><img src="https://github.com/ericwang915/agent-hive/actions/workflows/test.yml/badge.svg" alt="测试"></a>
  <img src="https://img.shields.io/badge/platform-macOS%2012%2B-lightgrey" alt="macOS 12 及以上">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT 许可"></a>
</p>

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/demo-dark.webp"><img src="docs/shots/demo.webp" alt="半分钟看懂 Agent Hive：只发一条消息，Hazel 用 Claude Code 写完，Buzz 用 Codex 评审并退回一个问题，Hazel 修好，Buzz 通过，Mochi 用 Gemini 跑完测试"></picture></p>
<p align="center"><sub>录的是真实的应用，项目是虚构的小店，agent 的回答是为录制写好的。</sub></p>

## 为什么要一个蜂巢

- **是团队，不是一排标签页。** 把一个 agent 拖到另一个上，前一个做完它就接手。评审的那个会把活退回去，直到改好，而且可以跨不同的 CLI。
- **记得住。** 说一次就行。每个 agent（这里叫**蜜蜂**）都有自己的记忆和技能，都是你能直接看、直接改的 Markdown 文件。
- **你不在，它照常干活。** 按时间、有新提交、有 PR 或检查失败时启动。每天花多少有上限。
- **用你的订阅，在你的 Mac 上。** 它运行的是你已经登录的 CLI，用你的 Claude、ChatGPT 或其他订阅。不用注册账号，没有服务器，没有遥测，也不用交出 API key。

## 安装

```bash
curl -fsSL https://raw.githubusercontent.com/ericwang915/agent-hive/main/install.sh | bash
```

也可以用 `brew install --cask ericwang915/tap/agent-hive`，或下载 [Apple 芯片](https://github.com/ericwang915/agent-hive/releases/latest/download/Agent-Hive-arm64.dmg)、[Intel](https://github.com/ericwang915/agent-hive/releases/latest/download/Agent-Hive-x64.dmg) 的安装镜像。经过 Apple 签名和公证，需要 macOS 12 或更高版本。

**最初的五分钟**

1. 打开应用。它会列出在你 Mac 上找到的编程 CLI；一个都没有时，会告诉你怎么装。
2. **打开一个项目**（Open a project），选文件夹，就能在里面用 Claude Code、Codex 或其他 CLI 聊天，不需要先有蜜蜂。
3. 想要一个明天还在的 agent，就**做一只蜜蜂**（Make your first bee）：起个名字，写一句它负责什么，或者直接选现成的模板。
4. **把第二只蜜蜂拖到它上面**，选接手后做什么，比如评审。然后发一条消息，看它们干活。

<details>
<summary><b>支持</b> Claude Code、Codex、Gemini CLI、Cursor Agent、Antigravity、Grok CLI、DeepSeek Harness、Hermes、OpenClaw，以及任何能接收提示词的命令</summary>

| CLI | 命令 |
|---|---|
| [Claude Code](https://docs.claude.com/en/docs/claude-code) | `claude` |
| [Codex](docs/CLIS.zh-CN.md#codex-cli) | `codex` |
| [Gemini CLI](docs/CLIS.zh-CN.md#gemini-cli) | `gemini` |
| Cursor Agent | `agent` 或 `cursor-agent` |
| Antigravity | `agy` |
| Grok CLI | `grok` |
| DeepSeek Harness | `dsh` |
| [Hermes](https://github.com/NousResearch/hermes-agent) | `hermes` |
| [OpenClaw](https://docs.openclaw.ai) | `openclaw`，它的 Gateway 要在运行 |
| 其他能接收提示词的工具 | 你自己写的命令行，里面带 `{prompt}` |

[每个 CLI 怎么安装、怎么运行、能设哪些权限 →](docs/CLIS.zh-CN.md)

`git` 用于 diff、分支和回退；GitHub CLI（`gh`）可选，用于 PR 和 issue。

</details>

## 能做什么

<table>
<tr>
<td width="42%" valign="middle">

### 会自查的小队

拖一下就把蜜蜂串起来。可以并行，可以合并结果，也可以互相评审，最多三轮。“测试失败时才继续”这样的条件，直接写出来就行。

[详细 →](docs/FEATURES.zh-CN.md#会自查的小队)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-hive-dark.webp"><img src="docs/shots/rm-hive.webp" alt="蜂巢视图：三只蜜蜂的小队，Buzz 评审 Hazel 的工作，Mochi 接在后面"></picture></td>
</tr>
<tr>
<td width="42%" valign="middle">

### Queen：带着所有蜜蜂的领队

告诉 Queen 你要什么，她挑蜜蜂、分派、汇总。也可以开一个群，把 Claude Code、Codex、Gemini 上的蜜蜂放在一起，@ 你要的那几只。

[详细 →](docs/FEATURES.zh-CN.md#queen整个群的领队)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-group-dark.webp"><img src="docs/shots/rm-group.webp" alt="群聊：Queen 汇总两只蜜蜂的结果"></picture></td>
</tr>
<tr>
<td width="42%" valign="middle">

### 从 issue 到合并的 PR

每件事都可以有自己的分支和文件夹。在 diff 的某一行上写批注，提交、推送、开 PR；检查没过时，把日志交回给蜜蜂。

[详细 →](docs/FEATURES.zh-CN.md#从开分支到合并-pr)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-changes-dark.webp"><img src="docs/shots/rm-changes.webp" alt="Changes 标签：diff，旁边是改动的文件和提交框"></picture></td>
</tr>
<tr>
<td width="42%" valign="middle">

### 你们都看得见的浏览器

蜜蜂打开自己做的页面，点一遍，读报错。付款、发送、删除之前会先问；要登录时，把浏览器交给你。

[详细 →](docs/FEATURES.zh-CN.md#自带浏览器)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-browser-dark.webp"><img src="docs/shots/rm-browser.webp" alt="聊天旁边的浏览器里打开着正在测试的页面"></picture></td>
</tr>
<tr>
<td width="42%" valign="middle">

### 你不在，它照常干活

定时、新提交、GitHub 事件，或另一只蜜蜂做完时启动。没有值得说的就保持安静；订阅还剩多少，写在窗口最下面一行。

[详细 →](docs/FEATURES.zh-CN.md#你不在它照常干活)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-autos-dark.webp"><img src="docs/shots/rm-autos.webp" alt="自动任务页面"></picture></td>
</tr>
<tr>
<td width="42%" valign="middle">

### 记得住，也更省

每天夜里，当天的聊天整理成记忆，有效的步骤写成技能，没人用的技能会被指出来。长聊天在变贵之前先做总结。

[详细 →](docs/FEATURES.zh-CN.md#记得住也更省)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-memory-dark.webp"><img src="docs/shots/rm-memory.webp" alt="一只蜜蜂学到的东西，一条一行"></picture></td>
</tr>
<tr>
<td width="42%" valign="middle">

### 蜜蜂能查的 Wiki

放进链接、笔记和文件，Librarian 把它们整理成互相链接、写明出处的短页面，蜜蜂据此回答。

[详细 →](docs/FEATURES.zh-CN.md#蜜蜂能查的-wiki)

</td>
<td width="58%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/shots/rm-wiki-dark.webp"><img src="docs/shots/rm-wiki.webp" alt="Wiki：左边是页面列表，右边是相互链接的图谱"></picture></td>
</tr>
</table>

还有：和一只蜜蜂开多个聊天、连同文件一起退回到之前某条消息、聊到一半换 CLI、终端和文件编辑器，以及 [30 套配色主题](docs/FEATURES.zh-CN.md#外观由你定)。[全部功能 →](docs/FEATURES.zh-CN.md)

<p align="center"><img src="docs/skins.svg" width="860" alt="五排角色，每排九个：最上面是蜜蜂，然后是女仆和男仆、女巫和男巫、猫和狗，最下面是动物、海洋生物和机器人"></p>
<p align="center"><i>每个 agent 都长得不一样：十套，共 288 个角色。</i></p>

## 安全与隐私

- 蜜蜂会在你的 Mac 上执行真实命令，权限由你选：只做计划、每步都问、由 Claude 自己把关每一步的 [Auto](https://code.claude.com/docs/en/permission-modes)（这三种限 Claude Code）、自由改文件，或全部允许。Hermes 只对它认为危险的命令提问；OpenClaw 按它自己设定的规则执行，Agent Hive 管不住它。“Allow all”只用在你信任的文件夹里。
- Agent Hive 没有服务器，没有遥测。它自己只会向 GitHub 查询新版本，并打开你或蜜蜂加进 Wiki 的链接。语义检索只在你打开时下载一次，之后不联网；查到的段落会随消息发给蜜蜂，也就会到它所用 CLI 的服务商。各个 CLI 照常和自己的服务商通信，和在终端里一样。
- 只监听 `127.0.0.1` 上的随机端口，令牌每次启动都换。
- 状态保存在 `~/Library/Application Support/Agent Hive/`；记忆、技能、Wiki 和蜜蜂的文件夹在 `~/AgentHive/`。“谁能用某个 Wiki”是为了分清楚，不是保密：能执行命令的蜜蜂读得到你能读的任何文件，所以别把密码放进去。

## 和其他工具的区别

截至 2027 年 1 月，以各项目自己的说明为准。

| 工具 | 核心思路 | 平台 | 许可 |
|---|---|---|---|
| **Agent Hive** | 一支常驻团队：每个 agent 有名字、有记忆，并在一条会自查的链上有自己的位置 | macOS | MIT |
| [Orca](https://github.com/stablyai/orca) | 一大批 agent，分布在 worktree、远程机器和手机上 | macOS、Windows、Linux、手机 | MIT |
| [Conductor](https://www.conductor.build) | 为 Claude Code、Codex、Cursor 准备的并行工作区，各有自己的分支，也可以在云端运行 | macOS | 闭源 |
| [Paradev](https://github.com/ParadevAI/Paradev) | 并行工作区，可以在本机、云端或远程机器上 | macOS、Linux、手机 | MIT |
| [Claude Squad](https://github.com/smtg-ai/claude-squad) | 一个终端里的多个 agent，各有自己的 git 工作区 | 终端 | AGPL-3.0 |

需要 Windows、Linux 或手机？用 Orca。想要了解你、各有分工、会互相交接的 agent？这就是它的用处。

## 常见问题

**免费吗？** 免费，MIT 许可。你只需要为自己已经在用的 CLI 付费。

**需要 API key 吗？** 不需要。CLI 在你的终端里能用，就能当蜜蜂，登录和额度都一样：Claude Pro 或 Max、ChatGPT Plus，或者你在那里配置好的 API key。

**我的代码会离开电脑吗？** 不会经过 Agent Hive。各个 CLI 发给自己服务商的内容和平时一样。

**能用我现有的 agent 吗？** 能。Bees 旁边的 **+** 可以导入带 `SOUL.md`、`AGENTS.md` 或 `CLAUDE.md` 的文件夹，连同记忆和技能。那个文件夹只读不改。

**怎么更新？** 有新版本时侧栏会出现 Upgrade 按钮，设置里也可以开启没有蜜蜂工作时自动更新。

**支持 Windows 或 Linux 吗？** 暂时不支持。

## 一起做

```bash
git clone https://github.com/ericwang915/agent-hive.git
cd agent-hive
npm install
npm start
```

Electron 加纯 HTML、CSS、JavaScript，没有框架，也没有构建步骤。代码结构和添加新 CLI 的方法（常常只要几行）见 [CONTRIBUTING.md](CONTRIBUTING.md)。想法和问题可以发在 [Discussions](https://github.com/ericwang915/agent-hive/discussions)，bug 发在 [Issues](https://github.com/ericwang915/agent-hive/issues)。

如果 Agent Hive 对你有用，点个 ⭐ 能让更多人找到它。

## 许可

[MIT](LICENSE)
