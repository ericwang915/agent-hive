# What Agent Hive does

[Back to the README](../README.md) · [中文](FEATURES.zh-CN.md)

## One page for each bee

The chat is in the middle. Beside it are the bee's role, tasks, files, changes, browser, memory, skills and wikis.

- **Several chats with one bee.** They share its role, memory and skills. Open one with ⌘T, or put two next to each other.
- **Write on while it works.** Messages wait in a queue you can edit, reorder or send at once. What you have not sent yet is still there after a restart.
- **One menu for the model.** Every CLI you have with its models, and how hard it thinks. Another CLI can take over a chat and is told what was said so far.
- **Go back.** Return to an earlier message, with the files as they were, or fork from it into a second chat.
- **See what it is doing.** Every command, file and search is a small cell, and a finished round folds into one line that opens again. Thinking shows how long it took. A sub-agent of Claude Code has a face and a name, with what it is at, its time and its tokens.
- **See what changed.** Under each answer are the files that round touched, one click from the file or the diff.
- **It asks when it is stuck**, with answers to pick from, and it goes on by itself when your plan's usage limit is over.
- **Run a command yourself.** Start a message with `!`: it runs in the bee's folder, and the bee sees what came out.
- **Keep a chat.** Copy an answer or the whole chat as Markdown, or save it as a file.
- **Read and change what makes it itself.** The Files tab opens its `SOUL.md`, `MEMORY.md` and skills beside the files of its folder.
- **Find your way back.** ⇧⌘T opens the chat you just closed, ⇧⌘A goes to the next one that waits for you.
- **A terminal, a file editor and previews** of what it made, all in the bee's folder. The + menu also opens [Claude Agent Teams](https://code.claude.com/docs/en/agent-teams) there.

## Teams that check their own work

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="shots/hive-dark.webp">
  <img src="shots/hive.webp" alt="The honeycomb view: a squad of three, where Buzz reviews Hazel's work and Mochi comes after, and four bees on their own">
</picture>

- **Drag one bee onto another** and it takes over when that one is done. Drop two on the same bee and they work in parallel; one more merges the results.
- **Review loops across engines.** A reviewer on Codex can send work back to a writer on Claude Code until it approves, for at most three rounds.
- **Conditions in plain words.** "Only when the tests fail": a small model checks it before the next bee starts.

## Queen, a lead for the whole group

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="shots/group-dark.webp">
  <img src="shots/group.webp" alt="A group chat: Queen gives a review to Buzz and a question to Puff and sums up what came back. Below, Hazel and Mochi are asked at once: Mochi has answered, and Hazel is running the tests">
</picture>

- **Tell her what you want.** She has her own place above the bees and leads all of them. She picks the bees, hands out the work, waits and sums it up. Only the bees she needs wake up.
- **Or lead it yourself.** `@mention` one bee or several, and they answer at the same time. For a message without a name you choose who replies: whoever it is about, everyone, or always the same bee.
- **Claude Code, Codex and Gemini in one chat.** Each bee has a conversation of its own in every group, so nothing mixes with its other work. Watch what each one is doing, stop just one, reply to a single answer, or send files to all of them.
- **Bees ask each other** a question or hand a job over, never with more rights than the bee it came from.

## From a branch to a merged pull request

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="shots/changes-dark.webp">
  <img src="shots/changes.webp" alt="The Changes tab: a diff in the middle, the list of changed files and the commit box on the right">
</picture>

- **Projects.** Open a folder, or paste a Git link and go on working while it is cloned. Click the project and start to chat, on Claude Code, Codex or any other CLI you have: you need no bee for that.
- **Workspaces.** Each piece of work gets a branch and a folder of its own (a git worktree). Start one from any branch on your Mac or on the server, from a GitHub issue, or on a pull request. When your copy is behind GitHub, it begins with the newer code.
- **Notes on the diff.** Click a line, write what should change, and send all your notes to the bee at once.
- **Commit, push, pull, switch branches, open the pull request**, with the message written for you if you like. When a check fails, **Fix checks** hands the logs to the bee.

## A browser of its own

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="shots/browser-dark.webp">
  <img src="shots/browser.webp" alt="Hazel's chat with the shop's orders page open in the browser beside it">
</picture>

- **You see what it does.** The bee opens pages, clicks and fills in forms beside the chat, and reads the errors a page logs, so it can try what it built.
- **It asks first** before a click that looks like paying, sending or deleting. Passwords and cards are yours to type: it hands you the browser.
- **Point at anything** on a page to put it into your message, or look at the page at phone size.
- **For testing what it built** it can pretend a location, block or fake a network answer to see how a page copes, and save a page as PDF.
- Sign-ins are kept apart from your own browser. To skip signing in again, copy your sign-in for one site from Chrome, Arc, Brave or Edge. Claude Code can use your Chrome too, if you switch that on.

Built on ideas and code from [fishbowl](https://github.com/ericwang915/fishbowl). Engines other than Claude Code use it as a shell command, and apart from Hermes need the permission "Allow all" for that. OpenClaw does not have it.

## Work that goes on without you

- **Automations.** At a time, every few minutes, on new commits, on GitHub events (pull requests, comments, failed checks) or when another bee is done. Runs the Mac slept through are caught up the same day. Each can have a model of its own, so the small jobs go to a small one.
- **Quiet when there is nothing to say.** A run with nothing to report stays out of your way, and a shell check can decide whether it starts at all.
- **A daily budget** stops automatic runs once it is used up. Close the lid and bees pause; open it and they go on.
- **What is left of your plans** is in the line along the bottom: the 5-hour and weekly limits of Claude Code, Codex and Antigravity (which has Gemini), and when they start again. With several Claude accounts, add them there and pick which one to use, or give a bee its own; your chats, settings and skills stay the same.
- **Activity** shows on one page what needs you, with the buttons to answer right there.

## It remembers, and spends less

- **Tell a bee once.** A lasting preference is saved in the same round, with an Undo beside it.
- **Overnight**, **Dreamer** turns the day's chats into memory and **Gardener** turns steps that worked into skills. Each line shows what it rests on, and you can take it off.
- **Skills that earn their place.** The Skills page shows how often each one was opened. Gardener names the ones nobody uses, the ones that are there twice and the ones that are out of date. You decide, and what you put away can be brought back.
- **Talk to them too.** Ask Dreamer what the hive knows about you, or to forget something. Ask Gardener to write down what a bee just did. They are in the **Court** at the top of the sidebar, with Queen and the Librarian, and each says what it is for when you open it.
- **Role, memory and skills are files** you can read and edit, for one bee, one project or the whole hive.
- **Fewer tokens.** Sessions are compacted before they get expensive, and MCP servers a bee does not need are left out. In a measured three-round task a bee carried about 30% less context per round than plain `claude -p` with the same setup (29k against 44k tokens).

## Wikis they can look things up in

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="shots/wiki-dark.webp">
  <img src="shots/wiki.webp" alt="The Wiki page: the tea shop's wiki with its pages on the left and a graph of how they are linked">
</picture>

- **Add a link, a text or a file** (PDF, Word, Markdown, web page). The **Librarian**, a built-in bee, works it into short pages that link to each other, and every page says which sources it rests on.
- **You choose who can use a wiki:** every bee, some of them, or the bees of a project. A bee is only told about its own wikis and can only search those.
- **See how it hangs together.** A graph shows which pages are linked, which ones everything depends on, what stands alone and what is still missing. Click a page to open it, or a gap to fill it.
- **Bees answer from it.** What you write is looked up first, by words and, if you turn it on, by meaning, so a question in Chinese finds a page in English. Answers link the pages they used. A good answer goes back into the wiki with one click.
- **Kept in order.** Write your own rules for a wiki, or let the Librarian check it for contradictions, outdated statements and missing links. Only you and the Librarian change pages.
- **When two sources disagree**, both stay on the page and you are asked which is right. Lines you write on a page stay when it is worked on again.
- **Plain Markdown files** in `~/AgentHive/wiki/`. This is a take on Andrej Karpathy's [LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f). Each source you add, and each check, costs one short run of your default CLI.
- **Search by meaning is a model on your Mac**: [Bekko](https://huggingface.co/hotchpotch/bekko-embedding-v1-a8m) (MIT), one download of 165 MB from Hugging Face when you turn it on, about 1 GB of memory while it is in use. It runs with [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) and [tokenizers.js](https://github.com/huggingface/tokenizers.js).

## A look of your own

<p align="center"><img src="shots/themes.webp" alt="The same window in six themes, side by side in strips: Solarized Light, Dracula, Rosé Pine Dawn, Nord, GitHub Light and Monokai"></p>

- **30 colour themes**, most of them known from VS Code: Dark Modern, GitHub, Monokai, Dracula, One Dark Pro, Nord, Tokyo Night, Catppuccin, Solarized, Gruvbox, Rosé Pine, high contrast and more. A theme covers the whole app, the chats and the terminal, and text that would be too faint on it is made stronger.
- **⌘K ⌘T** lists the themes and shows each one as you move through the list. Pick a light and a dark one, and they change when the Mac does.
- **Ten sets of characters.** Choose one for the whole hive, or give a single bee a look from any set.

The colours come from [VS Code](https://github.com/microsoft/vscode) and, for the themes of other authors, from the collection [tm-themes](https://github.com/shikijs/textmate-grammars-themes).
