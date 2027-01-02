#!/usr/bin/env python3
"""Writes the website: docs/index.html, docs/zh/index.html and docs/sitemap.xml. Run it after changing a text here, site.css or characters.html."""
import html, json, os, re, time
HERE = os.path.dirname(os.path.abspath(__file__)); DOCS = os.path.join(HERE, '..', '..', 'docs')
SITE = 'https://ericwang915.github.io/agent-hive/'; GH = 'https://github.com/ericwang915/agent-hive'; GET = GH + '/releases/latest/download/Agent-Hive-'
CURL = 'curl -fsSL https://raw.githubusercontent.com/ericwang915/agent-hive/main/install.sh | bash'; BREW = 'brew install --cask ericwang915/tap/agent-hive'
read = lambda f: open(os.path.join(HERE, f), encoding='utf8').read()
CLIS = 'Claude Code, Codex, Gemini CLI, Cursor Agent, Antigravity, DeepSeek Harness, Grok CLI, Hermes, OpenClaw'

EN = dict(
    lang='en', dir='', other='zh/', title='Agent Hive: Claude Code, Codex and Gemini as one team on your Mac',
    desc='A free, open-source Mac app that turns the coding CLIs you already have into a team. Each agent has a name, a job and a memory, hands its work to the next one, and keeps going while you are away.',
    nav=[('#teams', 'Features'), ('#compare', 'Compare'), ('#questions', 'Questions'), ('#install', 'Install')], switch='中文', readme=GH,
    h1=('Claude Code writes.', 'Codex reviews.', 'Gemini tests.'),
    sub='Agent Hive turns the coding CLIs you already have into a team. Each agent has a name, a job and a memory, hands its work to the next one, and keeps going while you are away.',
    get='Download for Mac', star='Star on GitHub', fine='Free and open source · macOS 12 or later · {a} or {b} · signed and notarized by Apple', chip=('Apple silicon', 'Intel'),
    film='Half a minute in Agent Hive: one message goes to Hazel, who writes the change on Claude Code. Buzz reviews it on Codex and sends it back. Hazel fixes it, Buzz approves, and Mochi runs the tests on Gemini', cap="The real app with a made-up shop; the agents' answers are scripted for the recording.", pause='Pause', play='Play', copy='Copy', copied='Copied', selected='Selected',
    under=[('Each agent is a bee', 'A coding CLI with a name, a role, a memory and a folder of its own. It is there again tomorrow.'), ('Your own plans', 'It runs the CLIs you are signed in to, with a Claude, ChatGPT or other plan. No API key to give away.'), ('Nothing in between', 'No account, no server and no telemetry. Memory, skills and wikis are files on your Mac.')],
    steps_h='From nothing to a team in a few minutes',
    steps=[('Open a project', 'Choose a folder or paste a Git link, and chat in it with any CLI you have.'), ('Make a bee', 'Give it a name and a line about its job, or take a ready-made one.'), ('Drag a second one onto it', 'It takes over when the first is done: reviewing, testing, whatever you write down.'), ('Write one message', 'They work it out among themselves and come back with the result, or with a question.')],
    teams=('Drag one bee onto another, and you have a team', 'Hazel writes on Claude Code, Buzz reviews on Codex and sends it back until it is right, Mochi tests with Gemini. Two bees can work in parallel, and a third merges what they made.', 'The honeycomb view: a squad of three with a review loop, and four bees on their own'),
    queen='Tell Queen what you want', queen_alt='A group chat: Queen sums up what Buzz and Puff found. Below, Hazel and Mochi are asked at once: Mochi has answered, and Hazel is running the tests',
    points=[('She hands out the work', 'Queen picks the bees, waits for their results and sums them up. Only the bees she needs wake up.'), ('Or you lead the group yourself', 'Mention one bee or several, and they answer at the same time. You choose who replies to a message without a name.'), ('Claude Code, Codex and Gemini in one chat', 'Each bee has its own conversation in every group. Watch what each one does, stop just one, or reply to a single answer.'), ('Bees help each other', 'One can ask another a question or hand a job over, never with more rights than it has itself.')],
    pr=('From an issue to a pull request', 'Every piece of work can have a branch and a folder of its own. Write notes on the lines of a diff and send them to the bee at once. Commit, push and open the pull request; when a check fails, the bee gets the logs.', 'The Changes tab: a diff in the middle, the changed files and the commit box on the right'),
    web=('A browser you both can see', 'A bee opens pages, clicks and fills in forms beside its chat, and reads the errors a page logs, so it can try what it built. It asks before it pays, sends or deletes, and hands you the browser to sign in.', "Hazel's chat, with the shop's orders page open in the browser beside it"),
    wiki=('A wiki your bees can look things up in', "Add links, notes and files. The Librarian, a built-in bee, turns them into short pages that link to each other and say where each fact is from. You choose which bees may use a wiki, and they answer from it. It is Markdown on your Mac, after Andrej Karpathy's LLM Wiki.", 'The wiki of a tea shop: its pages in a list, and a graph of how they are linked'),
    autos=('Work that goes on without you', 'At a time, on new commits, on a pull request or a failed check, or when another bee is done. A run with nothing to report stays quiet, and a daily limit holds it all in.', 'The Automations page: a daily summary of the mail, and a review for each new pull request'),
    memory=('Say it once, and it is remembered', "A bee writes down what you tell it, with an Undo beside it. Overnight the day's chats become memory, and steps that worked become skills. Skills nobody uses are pointed out, and you decide which ones go.", 'What Hazel has learned: exports hold what the page shows, amounts in full units, run the tests first'),
    themes=('In the colours you already like', '30 themes, most of them known from VS Code: Dracula, Nord, Monokai, Solarized, GitHub, Tokyo Night, Catppuccin and more. A theme covers the whole app, the chats and the terminal.', 'The same window in six themes, side by side in strips: Solarized Light, Dracula, Rosé Pine Dawn, Nord, GitHub Light and Monokai'),
    bees=('No two agents look alike', 'Ten sets with 288 characters: bees, maids, butlers, witches, wizards, cats, dogs, animals, sea creatures and robots. Each new agent gets one that nobody else has.'),
    compare=('How it compares', 'As of January 2027, going by what each project says about itself. Need Windows, Linux or your phone? Take Orca. Want agents that know you, have a job and hand work to each other? That is what this one is for.'),
    cols=('Tool', 'Built around', 'Runs on', 'License'),
    tools=[('Agent Hive', '', 'A standing team: each agent has a name, a memory and a place in a chain that checks its own work', 'macOS', 'MIT'), ('Orca', 'https://github.com/stablyai/orca', 'A fleet of agents across worktrees, remote machines and your phone', 'macOS, Windows, Linux, mobile', 'MIT'), ('Conductor', 'https://www.conductor.build', 'Parallel workspaces for Claude Code, Codex and Cursor, each with its own branch; also in the cloud', 'macOS', 'Proprietary'), ('Paradev', 'https://github.com/ParadevAI/Paradev', 'Parallel workspaces, on your machine, in the cloud or on a remote one', 'macOS, Linux, mobile', 'MIT'), ('Claude Squad', 'https://github.com/smtg-ai/claude-squad', 'Many agents in one terminal, each with its own git workspace', 'Terminal', 'AGPL-3.0')],
    questions='Questions',
    qa=[('Is it free?', 'Yes, under the MIT license. You pay only for the CLIs you already use.'), ('Do I need an API key?', 'No. If a CLI works in your terminal, it works here, with the same login and limits: Claude Pro or Max, ChatGPT Plus, or an API key you set up there.'), ('Which agents does it run?', CLIS + ', and any command that takes a prompt. The app shows which ones it found on your Mac.'), ('Does my code leave my machine?', 'Not through Agent Hive. It has no server and no telemetry; on its own it only asks GitHub for new releases. Each CLI sends what it always sends to its own provider.'), ('What may an agent do on my Mac?', 'What you allow, for each bee, and you can change it at any time from the chat. Most CLIs can be kept to editing files, or allowed everything; on Claude Code a bee can also only plan, or ask you at each step. OpenClaw follows its own rules. Use "Allow all" only in folders you trust.'), ('Can I bring an agent I already have?', 'Yes. Import a folder with a SOUL.md, AGENTS.md or CLAUDE.md, its memory and its skills. The folder is only read.'), ('Windows or Linux?', 'Not yet.')],
    install=('Install it', 'In Terminal', 'With Homebrew', 'Or take the disk image for {a} or {b}. You need at least one coding CLI, such as <code>claude</code>, <code>codex</code> or <code>gemini</code>; the app helps you get one.'),
    foot=[('GitHub', GH), ('Releases', GH + '/releases'), ('Discussions', GH + '/discussions'), ('All features', GH + '/blob/main/docs/FEATURES.md')], mit='Agent Hive, MIT license')

ZH = dict(
    lang='zh-CN', dir='../', other='../', title='Agent Hive：让 Claude Code、Codex 和 Gemini 在你的 Mac 上组成一支团队',
    desc='免费、开源的 Mac 应用，把你已经装好的编程 CLI 组成一支团队。每个 agent 有名字、有分工、有记忆，做完交给下一个，你不在的时候也照常干活。',
    nav=[('#teams', '功能'), ('#compare', '对比'), ('#questions', '常见问题'), ('#install', '安装')], switch='English', readme=GH + '/blob/main/README.zh-CN.md',
    h1=('Claude Code 写，', 'Codex 审，', 'Gemini 测'),
    sub='Agent Hive 把你已经装好的编程 CLI 组成一支团队。每个 agent 有名字、有分工、有记忆，做完交给下一个，你不在的时候也照常干活。',
    get='下载 Mac 版', star='在 GitHub 上点个 Star', fine='免费开源 · macOS 12 及以上 · {a} 或 {b} · 经过 Apple 签名和公证', chip=('Apple 芯片', 'Intel'),
    film='半分钟看懂 Agent Hive：只发一条消息，Hazel 用 Claude Code 写完，Buzz 用 Codex 评审并退回，Hazel 修好，Buzz 通过，Mochi 用 Gemini 跑完测试', cap='录的是真实的应用，项目是虚构的小店，agent 的回答是为录制写好的。', pause='暂停', play='播放', copy='复制', copied='已复制', selected='已选中',
    under=[('每个 agent 是一只蜜蜂', '一个编程 CLI，加上名字、角色、记忆和自己的文件夹。明天打开，它还在。'), ('用你自己的订阅', '它运行的是你已经登录的 CLI，用你的 Claude、ChatGPT 或其他订阅，不用交出 API key。'), ('中间没有别人', '不用注册账号，没有服务器，没有遥测。记忆、技能和 Wiki 都是你 Mac 上的文件。')],
    steps_h='几分钟，从零到一支团队',
    steps=[('打开一个项目', '选一个文件夹，或粘贴 Git 链接，就能用你有的任何 CLI 在里面聊天。'), ('做一只蜜蜂', '起个名字，写一句它负责什么，或者直接用现成的模板。'), ('把第二只拖到它上面', '第一只做完它就接手：评审、测试，或者你写下的任何事。'), ('发一条消息', '它们自己商量着做完，带着结果回来，拿不准时会问你。')],
    teams=('把一只拖到另一只上，就是一支小队', 'Hazel 用 Claude Code 写，Buzz 用 Codex 审，不对就退回去，Mochi 用 Gemini 测。两只可以并行，第三只把结果合起来。', '蜂巢视图：三只蜜蜂的小队带评审循环，另外四只各自独立'),
    queen='告诉 Queen 你要什么', queen_alt='群聊：Queen 汇总 Buzz 和 Puff 的发现；下面同时问了 Hazel 和 Mochi，Mochi 已经回答，Hazel 正在跑测试',
    points=[('她来分派', 'Queen 挑蜜蜂、等结果、做汇总，只叫醒需要的那几只。'), ('也可以自己带', '@ 一只或几只，它们同时回答。不写名字的消息由谁回，你来定。'), ('Claude Code、Codex、Gemini 在同一个群里', '每只蜜蜂在每个群里都有自己的对话。你能看到每只在做什么，只停其中一只，或单独回复某条回答。'), ('蜜蜂互相帮忙', '可以互相提问，也可以转交工作，权限不会高于交出工作的那只。')],
    pr=('从 issue 到 PR', '每件事都可以有自己的分支和文件夹。在 diff 的某一行上写批注，写完一次发给蜜蜂。提交、推送、开 PR；检查没过时，日志直接交给蜜蜂。', 'Changes 标签：中间是 diff，右边是改动的文件和提交框'),
    web=('你们都看得见的浏览器', '蜜蜂在聊天旁边打开网页、点击、填表，也能读到页面的报错，所以做完的东西可以自己试。付款、发送、删除之前会先问；要登录时，把浏览器交给你。', 'Hazel 的聊天，旁边的浏览器里打开着商店的订单页面'),
    wiki=('蜜蜂能查的 Wiki', '放进链接、笔记和文件，内置的 Librarian 把它们整理成互相链接的短页面，每条都写明出处。哪些蜜蜂能用由你定，它们据此回答。都是你 Mac 上的 Markdown，思路来自 Andrej Karpathy 的 LLM Wiki。', '一家茶店的 Wiki：页面列表，以及页面之间如何相连的图谱'),
    autos=('你不在，它照常干活', '按时间，有新提交、PR 或检查失败时，或者另一只蜜蜂做完时启动。没有值得说的就保持安静，每天花多少有上限。', '自动任务页面：每天汇总邮件，每个新 PR 自动评审'),
    memory=('说一次，它就记住', '你说过的话，蜜蜂会记下来，旁边有撤销按钮。每天夜里，当天的聊天整理成记忆，有效的步骤写成技能。没人用的技能会被指出来，去留由你决定。', 'Hazel 学到的东西：导出内容和页面一致，金额用整单位，先跑测试'),
    themes=('用你习惯的配色', '30 套主题，大多是 VS Code 里常见的：Dracula、Nord、Monokai、Solarized、GitHub、Tokyo Night、Catppuccin 等。主题作用于整个应用、聊天和终端。', '同一个窗口的六套配色，斜条并排'),
    bees=('每个 agent 都长得不一样', '十套，共 288 个角色：蜜蜂、女仆、男仆、女巫、男巫、猫、狗、动物、海洋生物和机器人。新来的 agent 会拿到一个还没人用的形象。'),
    compare=('和其他工具的区别', '截至 2027 年 1 月，以各项目自己的说明为准。需要 Windows、Linux 或手机？用 Orca。想要了解你、各有分工、会互相交接的 agent？这就是它的用处。'),
    cols=('工具', '核心思路', '平台', '许可'),
    tools=[('Agent Hive', '', '一支常驻团队：每个 agent 有名字、有记忆，并在一条会自查的链上有自己的位置', 'macOS', 'MIT'), ('Orca', 'https://github.com/stablyai/orca', '一大批 agent，分布在 worktree、远程机器和手机上', 'macOS、Windows、Linux、手机', 'MIT'), ('Conductor', 'https://www.conductor.build', '为 Claude Code、Codex、Cursor 准备的并行工作区，各有自己的分支，也可以在云端运行', 'macOS', '闭源'), ('Paradev', 'https://github.com/ParadevAI/Paradev', '并行工作区，可以在本机、云端或远程机器上', 'macOS、Linux、手机', 'MIT'), ('Claude Squad', 'https://github.com/smtg-ai/claude-squad', '一个终端里的多个 agent，各有自己的 git 工作区', '终端', 'AGPL-3.0')],
    questions='常见问题',
    qa=[('免费吗？', '免费，MIT 许可。你只需要为自己已经在用的 CLI 付费。'), ('需要 API key 吗？', '不需要。CLI 在你的终端里能用，在这里就能用，登录和额度都一样：Claude Pro 或 Max、ChatGPT Plus，或者你在那里配置好的 API key。'), ('支持哪些 agent？', CLIS.replace(', ', '、') + '，以及任何能接收提示词的命令。打开应用就能看到你的 Mac 上有哪些。'), ('我的代码会离开电脑吗？', '不会经过 Agent Hive。它没有服务器，没有遥测，自己只会向 GitHub 查询新版本。各个 CLI 发给自己服务商的内容和平时一样。'), ('agent 能在我的 Mac 上做什么？', '你允许什么就做什么，每只蜜蜂单独设，随时可以在聊天里改。多数 CLI 可以设为自由改文件，或全部允许；Claude Code 还可以只做计划，或每步都问你。OpenClaw 按它自己的规则执行。“Allow all”只用在你信任的文件夹里。'), ('能用我现有的 agent 吗？', '能。可以导入带 SOUL.md、AGENTS.md 或 CLAUDE.md 的文件夹，连同记忆和技能。那个文件夹只读不改。'), ('支持 Windows 或 Linux 吗？', '暂时不支持。')],
    install=('安装', '在终端里', '用 Homebrew', '也可以下载 {a} 或 {b} 的安装镜像。至少需要一个编程 CLI，比如 <code>claude</code>、<code>codex</code> 或 <code>gemini</code>；还没有的话，应用会告诉你怎么装。'),
    foot=[('GitHub', GH), ('发布页', GH + '/releases'), ('讨论区', GH + '/discussions'), ('全部功能', GH + '/blob/main/docs/FEATURES.zh-CN.md')], mit='Agent Hive，MIT 许可')

esc = html.escape
PERCH = ['q', '1', '3', '7', '6', '11', '9']


def page(t):
    d = t['dir']; url = SITE + ('' if t is EN else 'zh/')
    pic = lambda n, alt, w, h, cls='shot': f'<picture><source media="(prefers-color-scheme: dark)" srcset="{d}shots/{n}-dark.webp"><img{f" class={chr(34)}{cls}{chr(34)}" if cls else ""} src="{d}shots/{n}.webp" alt="{esc(alt)}" width="{w}" height="{h}" loading="lazy"></picture>'
    dmg = [f'<a href="{GET}{a}.dmg">{l}</a>' for a, l in zip(('arm64', 'x64'), t['chip'])]
    line = lambda c: f'<div class="code"><span>{c}</span><button type="button">{t["copy"]}</button></div>'
    big = lambda k, n, w, h, id='': f'''
  <section{f' id="{id}"' if id else ''}>
    <div class="head">
      <h2>{t[k][0]}</h2>
      <p class="lead">{t[k][1]}</p>
    </div>
    {pic(n, t[k][2], w, h)}
  </section>
'''
    half = lambda k, n, w, h: f'''<div>
        <h2>{t[k][0]}</h2>
        <p class="lead">{t[k][1]}</p>
        <div class="frame">{pic(n, t[k][2], w, h, '')}</div>
      </div>'''
    ld = [{'@context': 'https://schema.org', '@type': 'SoftwareApplication', 'name': 'Agent Hive', 'applicationCategory': 'DeveloperApplication', 'operatingSystem': 'macOS 12 or later', 'description': t['desc'], 'url': url, 'downloadUrl': GH + '/releases/latest', 'image': SITE + 'social-preview.png', 'license': 'https://opensource.org/license/mit', 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}, 'sameAs': [GH]},
          {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in t['qa']]}]
    cells = read('characters.html').replace('src="skins/', f'src="{d}skins/')
    css = read('site.css').replace('url(fonts/', f'url({d}fonts/').strip()
    return f'''<!doctype html>
<html lang="{t['lang']}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{t['title']}</title>
<meta name="description" content="{esc(t['desc'])}">
<link rel="canonical" href="{url}">
<link rel="alternate" hreflang="en" href="{SITE}">
<link rel="alternate" hreflang="zh" href="{SITE}zh/">
<link rel="alternate" hreflang="x-default" href="{SITE}">
<meta property="og:title" content="{esc(t['title'])}">
<meta property="og:description" content="{esc(t['desc'])}">
<meta property="og:image" content="{SITE}social-preview.png">
<meta property="og:url" content="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Agent Hive">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#FDFCFA" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1F1E1D" media="(prefers-color-scheme: dark)">
<link rel="icon" href="{d}icon.png">
<link rel="preload" href="{d}fonts/nunito.woff2" as="font" type="font/woff2" crossorigin>
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False).replace('</', '<' + chr(92) + '/')}</script>
<style>
{css}
</style>
</head>
<body>
<!-- written by scripts/site/build.py -->
<div class="wrap">
  <nav>
    <a class="brand" href="./"><img src="{d}icon.png" alt="" width="34" height="34">Agent Hive</a>
    {''.join(f'<a class="opt" href="{a}">{l}</a>' for a, l in t['nav'])}
    <a href="{t['other']}" lang="{'zh-CN' if t is EN else 'en'}">{t['switch']}</a>
    <a href="{GH}">GitHub</a>
  </nav>

  <header class="hero">
    <h1>{' '.join(f'<span>{x}</span>' for x in t['h1']) if t is EN else ''.join(f'<span>{x}</span>' for x in t['h1'])}</h1>
    <p>{t['sub']}</p>
    <div class="cta">
      <a class="btn main" id="dl" href="{GH}/releases/latest">{t['get']}</a>
      <a class="btn" href="{GH}">{t['star']}</a>
    </div>
    {line(BREW)}
    <div class="fine">{t['fine'].format(a=dmg[0], b=dmg[1])}</div>
    <div class="perch" aria-hidden="true">{''.join(f'<img src="{d}skins/bee/{n}.webp" alt="" width="92" height="92">' for n in PERCH)}</div>
    <div class="window"><video muted loop playsinline preload="metadata" poster="{d}shots/demo-poster.webp" aria-label="{esc(t['film'])}" width="1280" height="850"><source src="{d}shots/demo-dark.mp4" type="video/mp4" media="(prefers-color-scheme: dark)"><source src="{d}shots/demo.mp4" type="video/mp4"></video><button type="button" data-play="{t['play']}" data-pause="{t['pause']}">{t['play']}</button></div>
    <p class="cap">{t['cap']}</p>
    <div class="under" style="text-align:left">
      {''.join(f'<div><b>{a}</b>{b}</div>' for a, b in t['under'])}
    </div>
  </header>

  <section>
    <h2 style="margin-bottom:34px">{t['steps_h']}</h2>
    <ol class="steps">{''.join(f'<li><b>{a}</b>{b}</li>' for a, b in t['steps'])}</ol>
  </section>
{big('teams', 'web-hive', 1500, 963, 'teams')}
  <section>
    <div class="split">
      <div>
        <h2>{t['queen']}</h2>
        <ul class="points">{''.join(f'<li><b>{a}</b>{b}</li>' for a, b in t['points'])}</ul>
      </div>
      {pic('web-group', t['queen_alt'], 924, 1788)}
    </div>
  </section>
{big('pr', 'web-changes', 1500, 968)}{big('web', 'web-browser', 1500, 1216)}
  <section>
    <div class="pair">
      {half('autos', 'web-autos', 1500, 884)}
      {half('memory', 'web-memory', 792, 1000)}
    </div>
  </section>
{big('wiki', 'web-wiki', 1500, 1216)}
  <section>
    <div class="head">
      <h2>{t['themes'][0]}</h2>
      <p class="lead">{t['themes'][1]}</p>
    </div>
    <img class="shot" style="border:0;border-radius:16px" src="{d}shots/themes.webp" alt="{esc(t['themes'][2])}" width="1500" height="920" loading="lazy">
  </section>
</div>

<div class="comb" id="bees">
  <div class="wrap">
    <h2>{t['bees'][0]}</h2>
    <p class="lead">{t['bees'][1]}</p>
  </div>
{cells.rstrip()}

<div class="wrap">
  <section id="compare">
    <div class="head">
      <h2>{t['compare'][0]}</h2>
      <p class="lead">{t['compare'][1]}</p>
    </div>
    <div class="tbl"><table>
      <thead><tr>{''.join(f'<th scope="col">{c}</th>' for c in t['cols'])}</tr></thead>
      <tbody>{''.join('<tr><td>' + (f'<a href="{u}">{n}</a>' if u else n) + f'</td><td>{w}</td><td>{o}</td><td>{l}</td></tr>' for n, u, w, o, l in t['tools'])}</tbody>
    </table></div>
  </section>

  <section id="questions">
    <h2 style="margin-bottom:26px">{t['questions']}</h2>
    <div class="qa">{''.join(f'<details{" open" if i == 0 else ""}><summary>{q}</summary><p>{esc(a, False)}</p></details>' for i, (q, a) in enumerate(t['qa']))}</div>
  </section>

  <div class="get" id="install">
    <h2>{t['install'][0]}</h2>
    <p class="fine">{t['install'][1]}</p>
    {line(CURL)}
    <p class="fine">{t['install'][2]}</p>
    {line(BREW)}
    <p class="fine" style="margin-top:22px">{t['install'][3].format(a=dmg[0], b=dmg[1])}</p>
  </div>

  <footer>
    <span>{t['mit']}</span>
    {''.join(f'<a href="{u}">{l}</a>' for l, u in t['foot'])}
    <a href="{t['other']}">{t['switch']}</a>
  </footer>
</div>
<script>
// The disk image for this Mac's chip, where the browser tells which one it is
(async () => {{
  try {{
    const u = navigator.userAgentData, d = u && u.platform === 'macOS' && await u.getHighEntropyValues(['architecture'])
    if (d) document.getElementById('dl').href = '{GET}' + (d.architecture === 'arm' ? 'arm64' : 'x64') + '.dmg'
  }} catch {{}}
}})()
// The film runs while it is in sight, unless less motion is asked for
{{
  const v = document.querySelector('.window video'), b = v.nextElementSibling, dark = matchMedia('(prefers-color-scheme: dark)')
  let held = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (dark.matches) v.poster = '{d}shots/demo-dark-poster.webp'
  const say = () => {{ b.textContent = v.paused ? b.dataset.play : b.dataset.pause }}
  for (const k of ['play', 'pause']) v.addEventListener(k, say)
  b.addEventListener('click', () => {{ held = !v.paused; held ? v.pause() : v.play().catch(() => {{}}) }})
  new IntersectionObserver(([x]) => {{ if (!x.isIntersecting) v.pause(); else if (!held) v.play().catch(() => {{}}) }}, {{ threshold: .25 }}).observe(v)
  if (held) b.style.opacity = 1
}}
document.querySelectorAll('.code button').forEach(b => b.addEventListener('click', async () => {{
  const t = b.previousElementSibling
  try {{ await navigator.clipboard.writeText(t.textContent); b.textContent = '{t['copied']}' }} catch {{ getSelection().selectAllChildren(t); b.textContent = '{t['selected']}' }}
  setTimeout(() => {{ b.textContent = '{t['copy']}' }}, 1600)
}}))
</script>
</body>
</html>
'''


if __name__ == '__main__':
    os.makedirs(os.path.join(DOCS, 'zh'), exist_ok=True)
    for t, f in ((EN, 'index.html'), (ZH, 'zh/index.html')):
        s = page(t); open(os.path.join(DOCS, f), 'w', encoding='utf8').write(s)
        for p in set(re.findall(r'(?:src|srcset|poster|href)="((?:\.\./)?(?:shots|skins|fonts|icon)[^"]*)"', s)):
            assert os.path.exists(os.path.join(DOCS, os.path.dirname(f), p)), p
        print(f, len(s) // 1024, 'KB')
    day = time.strftime('%Y-%m-%d')
    open(os.path.join(DOCS, 'sitemap.xml'), 'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'  <url><loc>{SITE}{p}</loc><lastmod>{day}</lastmod></url>\n' for p in ('', 'zh/')) + '</urlset>\n')
