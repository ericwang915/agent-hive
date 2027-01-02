<p align="center"><img src="icon.png" width="104" alt="Agent Hive 标志：蜂巢上的蜂后"></p>
<h1 align="center">Agent Hive</h1>
<p align="center"><b>让你的编程 agent 像蜂群一样协作。</b><br>
免费、开源的 Mac 应用：Claude Code、Codex、Gemini CLI、Cursor Agent 等在同一个窗口里一起工作，<br>互相交接，你不在的时候也照常干活。</p>
<p align="center">
  <a href="https://github.com/ericwang915/agent-hive/releases/latest"><img src="https://img.shields.io/github/v/release/ericwang915/agent-hive?label=release&color=F0A93B" alt="最新版本"></a>
  <a href="https://github.com/ericwang915/agent-hive/releases"><img src="https://img.shields.io/github/downloads/ericwang915/agent-hive/total?label=downloads&color=F0A93B" alt="下载量"></a>
  <a href="https://github.com/ericwang915/agent-hive/stargazers"><img src="https://img.shields.io/github/stars/ericwang915/agent-hive?label=stars&color=F0A93B" alt="GitHub stars"></a>
  <a href="https://github.com/ericwang915/agent-hive/actions/workflows/test.yml"><img src="https://github.com/ericwang915/agent-hive/actions/workflows/test.yml/badge.svg" alt="测试"></a>
  <img src="https://img.shields.io/badge/platform-macOS%2012%2B-lightgrey" alt="macOS 12 及以上">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT 许可"></a>
</p>
<p align="center">
  <a href="https://github.com/ericwang915/agent-hive/releases/latest"><b>下载 Mac 版</b></a> · <a href="#安装">安装</a> · <a href="#能做什么">能做什么</a> · <a href="#常见问题">常见问题</a> · <a href="https://ericwang915.github.io/agent-hive/">官网</a> · <a href="README.md">English</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/shots/chat-dark.webp">
  <img src="docs/shots/chat.webp" alt="Agent Hive 主窗口：左边是蜜蜂和它们的聊天，中间是和 Hazel 的对话，右边是 Hazel 的角色、正在做的事、任务和所属项目">
</picture>

每个 agent 是一只**蜜蜂**：一个编程 CLI，加上名字、角色、记忆和自己的文件夹。你可以和一只单独聊，可以把几只串起来（一只写、一只审），也可以告诉 **Queen（蜂后）**你要什么，由她分派。

它用的是你已经装好、已经登录的 CLI，包括 Claude 或 ChatGPT 的订阅。不用注册账号，没有服务器，也不用交出 API key。

<p align="center"><img src="docs/skins.svg" width="860" alt="五排角色，每排九个：最上面是蜜蜂，然后是女仆和男仆、女巫和男巫、猫和狗，最下面是动物、海洋生物和机器人"></p>
<p align="center"><i>十套共 288 个角色：蜜蜂、女仆、男仆、女巫、男巫、猫、狗、动物、海洋生物和机器人。每个 agent 都长得不一样。</i></p>

## 安装

```bash
curl -fsSL https://raw.githubusercontent.com/ericwang915/agent-hive/main/install.sh | bash
```

也可以用 `brew install --cask ericwang915/tap/agent-hive`，或者到[发布页](https://github.com/ericwang915/agent-hive/releases)下载 `.dmg`。应用经过 Apple 签名和公证，支持 Apple 芯片和 Intel。

需要 macOS 12 或更高版本，并且 `PATH` 里至少有下面一个：

| CLI | 命令 |
|---|---|
| [Claude Code](https://docs.claude.com/en/docs/claude-code) | `claude` |
| Codex | `codex` |
| Gemini CLI | `gemini` |
| Cursor Agent | `agent` 或 `cursor-agent` |
| Antigravity | `agy` |
| Grok CLI | `grok` |
| DeepSeek Harness | `dsh` |
| [Hermes](https://github.com/NousResearch/hermes-agent) | `hermes` |
| [OpenClaw](https://docs.openclaw.ai) | `openclaw`，它的 Gateway 要在运行 |
| 其他能接收提示词的工具 | 你自己写的命令行，里面带 `{prompt}` |

`git` 用于 diff、分支和回退；GitHub CLI（`gh`）可选，用于 PR 和 issue。

## 能做什么

### 每只蜜蜂一个页面

中间是聊天，旁边是它的角色、任务、文件、改动、浏览器、记忆、技能和 Wiki。

- **一只蜜蜂，多个聊天。** 共用角色、记忆和技能。⌘T 新开一个，也可以两个并排看。
- **它干活时你可以接着写。** 消息先排队，可以改、可以换顺序，也可以马上发出。没发出去的字，重启后还在。
- **一个菜单选模型。** 列出你有的每个 CLI 和它的模型，以及想多深。也可以让另一个 CLI 接手聊天，它会知道之前说了什么。
- **回到过去。** 退回到之前某条消息，文件一起还原；或者从那里分叉出第二个聊天。
- **看得见它在做什么。** 每条命令、每个文件、每次搜索都是一个小格子；一轮做完收成一行，点开还能看。思考会写明用了多久。Claude Code 的子 agent 有自己的脸和名字，以及正在做什么、用时和 token。
- **看得见改了什么。** 每条回答下面列出这一轮动过的文件，点一下就打开文件或 diff。
- **卡住了会问你**，并给出选项。订阅额度用完时，到点后它自己接着做。
- **自己跑命令。** 消息以 `!` 开头，就在它的文件夹里执行，结果它也看得到。
- **把聊天留下来。** 一条回答或整个聊天都能复制成 Markdown，也能存成文件。
- **找得回来。** ⇧⌘T 重新打开刚关掉的聊天，⇧⌘A 跳到下一个等你回答的。
- **终端、文件编辑器和预览**都在它的文件夹里，随手可用。+ 菜单还能在那里打开 [Claude Agent Teams](https://code.claude.com/docs/en/agent-teams)。

### 会自查的小队

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/shots/hive-dark.webp">
  <img src="docs/shots/hive.webp" alt="蜂巢视图：三只蜜蜂的小队，Buzz 评审 Hazel 的工作，Mochi 接在后面；另外四只各自独立">
</picture>

- **把一只拖到另一只上**，前一只做完它就接手。两只拖到同一只上会并行，再来一只负责合并。
- **跨引擎的评审循环。** Codex 上的评审者可以把活退回给 Claude Code 上的作者，直到通过，最多三轮。
- **用一句话写条件。** 比如“测试失败时才继续”，由一个小模型判断后再决定要不要叫醒下一只。

### Queen：整个群的领队

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/shots/group-dark.webp">
  <img src="docs/shots/group.webp" alt="群聊：Queen 让 Buzz 评审、让 Puff 调查，再汇总结果；下面同时问了 Hazel 和 Mochi，Mochi 已经回答，Hazel 正在跑测试">
</picture>

- **告诉她你要什么。** 她单独排在蜜蜂上面，带着所有蜜蜂。她挑蜜蜂、分派、等结果、汇总，只叫醒需要的那几只。
- **也可以自己带。** 在群里 `@` 一只或几只，它们同时回答；不写名字的消息由谁回，你来定：看内容决定、所有蜜蜂，或固定一只。
- **Claude Code、Codex、Gemini 在同一个群里。** 每只蜜蜂在每个群里都有自己的对话，不和它的其他工作混在一起。你能看到每只正在做什么，只停其中一只，单独回复某条回答，也可以把文件发给大家。
- **蜜蜂之间可以互相提问、转交工作**，权限不会高于交出工作的那只。

### 从开分支到合并 PR

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/shots/changes-dark.webp">
  <img src="docs/shots/changes.webp" alt="Changes 标签：中间是 diff，右边是改动的文件列表和提交框">
</picture>

- **项目。** 打开一个文件夹，或粘贴 Git 链接（克隆时你可以继续做别的）。点一下项目就能开聊，用 Claude Code、Codex 或你装的其他 CLI 都行，不需要先有蜜蜂。
- **工作区。** 每件事有自己的分支和文件夹（git worktree），可以从本地或服务器上的任意分支、GitHub issue 或 PR 开始。本地落后时，用 GitHub 上更新的代码起头。
- **在 diff 上写批注。** 点一行，写要改什么，写完一次发给蜜蜂。
- **提交、推送、开 PR**，说明可以让模型代写。检查没过时，**Fix checks** 会把日志交给蜜蜂。

### 自带浏览器

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/shots/browser-dark.webp">
  <img src="docs/shots/browser.webp" alt="Hazel 的聊天，旁边的浏览器里打开着商店的订单页面">
</picture>

- **它做什么你都看得见。** 蜜蜂在聊天旁边打开网页、点击、填表，也能读到页面的报错，所以做完的东西可以自己试。
- **先问再点。** 看起来像付款、发送、删除的点击都会先等你同意。密码和卡号由你来输：它会把浏览器交给你。
- **指给它看。** 在页面上点一下某个东西，就放进你的消息里；也能按手机尺寸查看页面。
- **测试自己做的页面时**，它能模拟定位、拦截或伪造网络响应来看页面怎么应对，也能把页面存成 PDF。
- 登录状态和你自己的浏览器分开。不想再登一次的话，可以把某个网站的登录从 Chrome、Arc、Brave 或 Edge 复制过来。Claude Code 也可以用你的 Chrome，需要你手动打开。

思路和部分代码来自 [fishbowl](https://github.com/ericwang915/fishbowl)。Claude Code 以外的引擎把它当作 shell 命令使用，除了 Hermes 都需要“Allow all”权限。OpenClaw 没有浏览器。

### 你不在，它照常干活

- **自动任务。** 按时间、每隔几分钟、有新提交、GitHub 事件（PR、评论、检查失败），或另一只蜜蜂做完时触发。电脑睡眠错过的，当天补跑。每个任务可以单独选模型，小活就交给小模型。
- **没事就不打扰。** 没有值得汇报的内容时保持安静；还可以先跑一条 shell 命令，决定要不要启动。
- **每日预算**用完后，自动任务就停。合上盖子它们暂停，打开后接着做。
- **订阅还剩多少**显示在最下面一行：Claude Code、Codex 和 Antigravity（Gemini 在它里面）的 5 小时和每周额度，以及什么时候恢复。有多个 Claude 账号时，在那里添加并选择用哪个，也可以给某只蜜蜂固定一个；聊天、设置和技能都不变。
- **Activity** 一页列出需要你处理的事，当场就能回答。

### 记得住，也更省

- **说一次就行。** 长期偏好当轮就存下来，旁边有撤销按钮。
- **每天夜里**，**Dreamer** 把当天的聊天整理成记忆，**Gardener** 把有效的步骤写成可复用的技能。每一条都能看到依据，也可以拿掉。
- **没用的技能会被找出来。** Skills 页显示每个技能用过几次。没人用的、重复的、过时的，Gardener 会列出来并写明理由；要不要收起来由你决定，收起来的随时能拿回来。
- **也可以直接和它们聊。** 问 Dreamer 蜂巢记得你什么，或让它忘掉某件事；让 Gardener 把一只蜜蜂刚做完的事写成技能。它们和 Queen、Librarian 一起在侧栏最上面的 **Court** 里，点进去就写着各自做什么。
- **角色、记忆、技能都是文件**，可以直接看、直接改，分别属于一只蜜蜂、一个项目或整个蜂巢。
- **更省 token。** 会话在变贵之前先压缩，用不到的 MCP 服务器不加载。在一次实测的三轮任务里，同样配置下每轮携带的上下文比直接用 `claude -p` 少约 30%（2.9 万对 4.4 万 token）。

### 蜜蜂能查的 Wiki

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/shots/wiki-dark.webp">
  <img src="docs/shots/wiki.webp" alt="Wiki 页面：茶店的 wiki，左边是页面列表，右边是页面之间如何相连的图谱">
</picture>

- **放进链接、文字或文件**（PDF、Word、Markdown、网页）。内置的 **Librarian（图书管理员）**把它整理成互相链接的短页面，每一页都写明依据哪些资料。
- **谁能用由你定：** 所有蜜蜂、其中几只，或某个项目的蜜蜂。一只蜜蜂只知道自己的 Wiki，也只能搜这些。
- **看得见结构。** 图谱显示哪些页面相连、哪些是核心、哪些没有连上、还缺哪些页。点页面就打开，点缺口就补写。
- **蜜蜂据此回答。** 你发的话会先在 Wiki 里查一遍：按关键词查，打开语义检索后也按意思查，所以中文问题能找到英文页面。回答里带着所用页面的链接；好的回答点一下就能存回 Wiki。
- **保持有序。** 可以给每个 Wiki 写自己的规则，也可以让 Librarian 检查矛盾、过时的说法和缺失的链接。能改页面的只有你和 Librarian。
- **两份资料说法不一**时，两种都留在页面上，并问你哪个对。你写在页面上的话，以后再整理也会保留。
- **都是普通 Markdown 文件**，在 `~/AgentHive/wiki/`。思路来自 Andrej Karpathy 的 [LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)。每加一份资料或做一次检查，会用默认 CLI 跑一小轮。
- **语义检索用的是你 Mac 上的模型**：[Bekko](https://huggingface.co/hotchpotch/bekko-embedding-v1-a8m)（MIT 许可），打开时从 Hugging Face 下载一次，165 MB，使用时约占 1 GB 内存。由 [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 和 [tokenizers.js](https://github.com/huggingface/tokenizers.js) 运行。

### 外观由你定

<p align="center"><img src="docs/shots/themes.webp" alt="同一个窗口的六套配色，斜条并排：Solarized Light、Dracula、Rosé Pine Dawn、Nord、GitHub Light 和 Monokai"></p>

- **30 套配色主题**，大多是 VS Code 里常见的：Dark Modern、GitHub、Monokai、Dracula、One Dark Pro、Nord、Tokyo Night、Catppuccin、Solarized、Gruvbox、Rosé Pine、高对比度等。主题作用于整个应用、聊天和终端；在某个底色上太淡的文字会自动加深或提亮。
- **⌘K ⌘T** 列出所有主题，移动到哪个就当场预览哪个。浅色、深色各选一个，就能跟着 Mac 切换。
- **十套角色。** 可以整个蜂巢用同一套，也可以给某一只蜜蜂单独挑任意一套里的形象。

配色来自 [VS Code](https://github.com/microsoft/vscode)；其他作者的主题取自 [tm-themes](https://github.com/shikijs/textmate-grammars-themes)。

## 安全与隐私

- 蜜蜂会在你的 Mac 上执行真实命令，权限由你选：只做计划、每步都问、由 Claude 自己把关每一步的 [Auto](https://code.claude.com/docs/en/permission-modes)（这三种限 Claude Code）、自由改文件，或全部允许。Hermes 只对它认为危险的命令提问；OpenClaw 按它自己设定的规则执行，Agent Hive 管不住它。“Allow all”只用在你信任的文件夹里。
- Agent Hive 没有服务器，没有遥测。它自己只会向 GitHub 查询新版本，并打开你或蜜蜂加进 Wiki 的链接。语义检索只在你打开时下载一次，之后不联网；查到的段落会随消息发给蜜蜂，也就会到它所用 CLI 的服务商。各个 CLI 照常和自己的服务商通信，和在终端里一样。
- 只监听 `127.0.0.1` 上的随机端口，令牌每次启动都换。
- 状态保存在 `~/Library/Application Support/Agent Hive/`；记忆、技能、Wiki 和蜜蜂的文件夹在 `~/AgentHive/`。“谁能用某个 Wiki”是为了分清楚，不是保密：能执行命令的蜜蜂读得到你能读的任何文件，所以别把密码放进去。

## 和其他工具的区别

以 2026 年 11 月的情况为准，最新功能请看各项目自己的说明。

| 工具 | 核心思路 | 适合 |
|---|---|---|
| **Agent Hive** | 一支常驻团队，有角色、记忆、定时、领队和评审循环。开源，macOS。 | 想让 agent 持续工作、互相交接，并在一个窗口里看管。 |
| [Conductor](https://www.conductor.build) | 并行工作区，每个 agent 一个 git worktree。闭源，macOS。 | 在一个仓库上同时开很多独立任务，再逐个审查。 |
| [Claude Squad](https://github.com/smtg-ai/claude-squad) | 基于 tmux 的终端界面，每个 agent 一个 git worktree。开源。 | 习惯待在终端里。 |
| [Vibe Kanban](https://github.com/BloopAI/vibe-kanban) | 任务看板，由 agent 领取。开源。 | 习惯按工单思考。 |
| Claude Code agent teams | 多个 Claude Code 实例互相发消息。 | 只用 Claude Code，想把一个任务拆开做。 |

## 常见问题

**免费吗？** 免费，MIT 许可。你只需要为自己已经在用的 CLI 付费。

**需要 API key 吗？** 不需要。CLI 在你的终端里能用，就能当蜜蜂，登录和额度都一样：Claude Pro 或 Max、ChatGPT Plus，或者你在那里配置好的 API key。

**我的代码会离开电脑吗？** 不会经过 Agent Hive。各个 CLI 发给自己服务商的内容和平时一样。

**能用我现有的 agent 吗？** 能。Bees 旁边的 **+** 可以导入带 `SOUL.md`、`AGENTS.md` 或 `CLAUDE.md` 的文件夹，连同记忆和技能。那个文件夹只读不改。

**怎么更新？** 有新版本时侧栏会出现 Upgrade 按钮，设置里也可以开启没有蜜蜂工作时自动更新。

**支持 Windows 或 Linux 吗？** 暂时不支持。

## 自己构建

```bash
git clone https://github.com/ericwang915/agent-hive.git
cd agent-hive
npm install
npm start
```

Electron 加纯 HTML、CSS、JavaScript，没有框架，也没有构建步骤。代码结构和添加新引擎的方法见 [CONTRIBUTING.md](CONTRIBUTING.md)。欢迎提 issue 和 PR，点个 ⭐ 能让更多人找到这个蜂巢。

## 许可

[MIT](LICENSE)
