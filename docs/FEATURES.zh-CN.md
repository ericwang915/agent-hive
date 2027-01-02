# Agent Hive 能做什么

[回到 README](../README.zh-CN.md) · [English](FEATURES.md)

## 每只蜜蜂一个页面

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

## 会自查的小队

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="shots/hive-dark.webp">
  <img src="shots/hive.webp" alt="蜂巢视图：三只蜜蜂的小队，Buzz 评审 Hazel 的工作，Mochi 接在后面；另外四只各自独立">
</picture>

- **把一只拖到另一只上**，前一只做完它就接手。两只拖到同一只上会并行，再来一只负责合并。
- **跨引擎的评审循环。** Codex 上的评审者可以把活退回给 Claude Code 上的作者，直到通过，最多三轮。
- **用一句话写条件。** 比如“测试失败时才继续”，由一个小模型判断后再决定要不要叫醒下一只。

## Queen：整个群的领队

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="shots/group-dark.webp">
  <img src="shots/group.webp" alt="群聊：Queen 让 Buzz 评审、让 Puff 调查，再汇总结果；下面同时问了 Hazel 和 Mochi，Mochi 已经回答，Hazel 正在跑测试">
</picture>

- **告诉她你要什么。** 她单独排在蜜蜂上面，带着所有蜜蜂。她挑蜜蜂、分派、等结果、汇总，只叫醒需要的那几只。
- **也可以自己带。** 在群里 `@` 一只或几只，它们同时回答；不写名字的消息由谁回，你来定：看内容决定、所有蜜蜂，或固定一只。
- **Claude Code、Codex、Gemini 在同一个群里。** 每只蜜蜂在每个群里都有自己的对话，不和它的其他工作混在一起。你能看到每只正在做什么，只停其中一只，单独回复某条回答，也可以把文件发给大家。
- **蜜蜂之间可以互相提问、转交工作**，权限不会高于交出工作的那只。

## 从开分支到合并 PR

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="shots/changes-dark.webp">
  <img src="shots/changes.webp" alt="Changes 标签：中间是 diff，右边是改动的文件列表和提交框">
</picture>

- **项目。** 打开一个文件夹，或粘贴 Git 链接（克隆时你可以继续做别的）。点一下项目就能开聊，用 Claude Code、Codex 或你装的其他 CLI 都行，不需要先有蜜蜂。
- **工作区。** 每件事有自己的分支和文件夹（git worktree），可以从本地或服务器上的任意分支、GitHub issue 或 PR 开始。本地落后时，用 GitHub 上更新的代码起头。
- **在 diff 上写批注。** 点一行，写要改什么，写完一次发给蜜蜂。
- **提交、推送、开 PR**，说明可以让模型代写。检查没过时，**Fix checks** 会把日志交给蜜蜂。

## 自带浏览器

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="shots/browser-dark.webp">
  <img src="shots/browser.webp" alt="Hazel 的聊天，旁边的浏览器里打开着商店的订单页面">
</picture>

- **它做什么你都看得见。** 蜜蜂在聊天旁边打开网页、点击、填表，也能读到页面的报错，所以做完的东西可以自己试。
- **先问再点。** 看起来像付款、发送、删除的点击都会先等你同意。密码和卡号由你来输：它会把浏览器交给你。
- **指给它看。** 在页面上点一下某个东西，就放进你的消息里；也能按手机尺寸查看页面。
- **测试自己做的页面时**，它能模拟定位、拦截或伪造网络响应来看页面怎么应对，也能把页面存成 PDF。
- 登录状态和你自己的浏览器分开。不想再登一次的话，可以把某个网站的登录从 Chrome、Arc、Brave 或 Edge 复制过来。Claude Code 也可以用你的 Chrome，需要你手动打开。

思路和部分代码来自 [fishbowl](https://github.com/ericwang915/fishbowl)。Claude Code 以外的引擎把它当作 shell 命令使用，除了 Hermes 都需要“Allow all”权限。OpenClaw 没有浏览器。

## 你不在，它照常干活

- **自动任务。** 按时间、每隔几分钟、有新提交、GitHub 事件（PR、评论、检查失败），或另一只蜜蜂做完时触发。电脑睡眠错过的，当天补跑。每个任务可以单独选模型，小活就交给小模型。
- **没事就不打扰。** 没有值得汇报的内容时保持安静；还可以先跑一条 shell 命令，决定要不要启动。
- **每日预算**用完后，自动任务就停。合上盖子它们暂停，打开后接着做。
- **订阅还剩多少**显示在最下面一行：Claude Code、Codex 和 Antigravity（Gemini 在它里面）的 5 小时和每周额度，以及什么时候恢复。有多个 Claude 账号时，在那里添加并选择用哪个，也可以给某只蜜蜂固定一个；聊天、设置和技能都不变。
- **Activity** 一页列出需要你处理的事，当场就能回答。

## 记得住，也更省

- **说一次就行。** 长期偏好当轮就存下来，旁边有撤销按钮。
- **每天夜里**，**Dreamer** 把当天的聊天整理成记忆，**Gardener** 把有效的步骤写成可复用的技能。每一条都能看到依据，也可以拿掉。
- **没用的技能会被找出来。** Skills 页显示每个技能用过几次。没人用的、重复的、过时的，Gardener 会列出来并写明理由；要不要收起来由你决定，收起来的随时能拿回来。
- **也可以直接和它们聊。** 问 Dreamer 蜂巢记得你什么，或让它忘掉某件事；让 Gardener 把一只蜜蜂刚做完的事写成技能。它们和 Queen、Librarian 一起在侧栏最上面的 **Court** 里，点进去就写着各自做什么。
- **角色、记忆、技能都是文件**，可以直接看、直接改，分别属于一只蜜蜂、一个项目或整个蜂巢。
- **更省 token。** 会话在变贵之前先压缩，用不到的 MCP 服务器不加载。在一次实测的三轮任务里，同样配置下每轮携带的上下文比直接用 `claude -p` 少约 30%（2.9 万对 4.4 万 token）。

## 蜜蜂能查的 Wiki

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="shots/wiki-dark.webp">
  <img src="shots/wiki.webp" alt="Wiki 页面：茶店的 wiki，左边是页面列表，右边是页面之间如何相连的图谱">
</picture>

- **放进链接、文字或文件**（PDF、Word、Markdown、网页）。内置的 **Librarian（图书管理员）**把它整理成互相链接的短页面，每一页都写明依据哪些资料。
- **谁能用由你定：** 所有蜜蜂、其中几只，或某个项目的蜜蜂。一只蜜蜂只知道自己的 Wiki，也只能搜这些。
- **看得见结构。** 图谱显示哪些页面相连、哪些是核心、哪些没有连上、还缺哪些页。点页面就打开，点缺口就补写。
- **蜜蜂据此回答。** 你发的话会先在 Wiki 里查一遍：按关键词查，打开语义检索后也按意思查，所以中文问题能找到英文页面。回答里带着所用页面的链接；好的回答点一下就能存回 Wiki。
- **保持有序。** 可以给每个 Wiki 写自己的规则，也可以让 Librarian 检查矛盾、过时的说法和缺失的链接。能改页面的只有你和 Librarian。
- **两份资料说法不一**时，两种都留在页面上，并问你哪个对。你写在页面上的话，以后再整理也会保留。
- **都是普通 Markdown 文件**，在 `~/AgentHive/wiki/`。思路来自 Andrej Karpathy 的 [LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)。每加一份资料或做一次检查，会用默认 CLI 跑一小轮。
- **语义检索用的是你 Mac 上的模型**：[Bekko](https://huggingface.co/hotchpotch/bekko-embedding-v1-a8m)（MIT 许可），打开时从 Hugging Face 下载一次，165 MB，使用时约占 1 GB 内存。由 [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 和 [tokenizers.js](https://github.com/huggingface/tokenizers.js) 运行。

## 外观由你定

<p align="center"><img src="shots/themes.webp" alt="同一个窗口的六套配色，斜条并排：Solarized Light、Dracula、Rosé Pine Dawn、Nord、GitHub Light 和 Monokai"></p>

- **30 套配色主题**，大多是 VS Code 里常见的：Dark Modern、GitHub、Monokai、Dracula、One Dark Pro、Nord、Tokyo Night、Catppuccin、Solarized、Gruvbox、Rosé Pine、高对比度等。主题作用于整个应用、聊天和终端；在某个底色上太淡的文字会自动加深或提亮。
- **⌘K ⌘T** 列出所有主题，移动到哪个就当场预览哪个。浅色、深色各选一个，就能跟着 Mac 切换。
- **十套角色。** 可以整个蜂巢用同一套，也可以给某一只蜜蜂单独挑任意一套里的形象。

配色来自 [VS Code](https://github.com/microsoft/vscode)；其他作者的主题取自 [tm-themes](https://github.com/shikijs/textmate-grammars-themes)。
