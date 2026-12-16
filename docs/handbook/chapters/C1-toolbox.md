---
id: c1-toolbox
title: Your toolbox
part: C
lead: The few tools you need, what each one is for, and which ones you can ignore at first.
---

## The essentials

| Tool | What it is for | You need it |
|---|---|---|
| **Claude Code** | The AI that reads the code, makes changes, runs checks and opens pull requests. Works in the browser (claude.ai/code), the desktop app or a terminal | From day one |
| **GitHub** | Where the code lives. You read pull requests, see checks and approve merges here | From day one |
| **The vault** (Obsidian) | The project memory: logs, decisions, facts. Readable as plain text on GitHub, nicer in the Obsidian app | From day one |
| **This handbook** | Your map. Paste chapters into an AI chat as context | From day one |
| **A browser** | To look at Staging and Beta, and to test changes | From day one |

## When you go deeper

| Tool | What it is for |
|---|---|
| **Figma** | The design system Compass and the screen file. The AI can read and write Figma through a connector |
| **Supabase dashboard** | The database: tables, logins, logs. The AI reaches it through a connector |
| **Stripe dashboard** | Payments in test mode |
| **Server access** | The rented machine in Frankfurt. Rarely needed. The deploy runs on its own |
| **Scaleway console** | The AI model account and its cost |

## How Claude Code works here

- **Cloud sessions.** Each session runs in a fresh, temporary container in the cloud, with the repository cloned into it. When the session ends, the container is gone. Anything worth keeping must be committed and pushed.
- **One branch per session.** The session works on its own branch and opens a pull request from it.
- **It reads the instructions first.** Every session loads `CLAUDE.md`, the project's briefing (Chapter C3).
- **It has connectors.** Supabase, Figma and others are connected to the account, so the AI can use them. Some are pre-approved, which means the AI can write to the database or Figma without asking. The instructions tell it to announce such writes in chat first.
- **It has skills.** Packaged instructions for specific jobs, for example `compass` for the design system or `uxui-architect` for design questions.

## What you can safely ignore at first

The repository has many folders from earlier attempts: `.agent/`, `.kiro/`, `automations/n8n/`, `stitch_exports/`, empty service folders, loose scripts in the root. You do not need them. Chapter C4 marks what is alive.

:::callout tip Your first hour
1. Open the repository on GitHub and read `CLAUDE.md`. It is in German, so let an AI translate it if needed.
2. Open the latest few merged pull requests and read their descriptions.
3. Open the vault and read the newest three daily logs in `08 Daily/`.
4. Open Staging in a browser and walk the user journey from Chapter A3.
:::

:::quiz
Q: What happens to a cloud session's work if it is not pushed?
A: It is lost when the container is reclaimed. Everything worth keeping must be committed and pushed.
Q: Where do you approve a change?
A: On GitHub, in the pull request, after the checks are green.
Q: What is the vault?
A: The Obsidian project memory in its own repository: daily logs, decisions, technical notes and single facts.
:::
