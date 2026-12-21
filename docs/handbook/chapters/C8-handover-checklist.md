---
id: c8-handover-checklist
title: Handover checklist
part: C
lead: Which accounts and accesses exist. Names only: passwords and keys are handed over in person, never in a document.
---

:::callout rule Never in writing
This list names services, never credentials. Passwords, keys and recovery codes go through a password manager or in person. If a key ever appears in a document, a chat or the code, treat it as leaked and rotate it.
:::

## Code and memory

- [ ] **GitHub**: the product repository (public), the vault repository, the motion repository (videos). Owner or admin rights, the repository secrets and variables for deploys.
- [ ] **Obsidian vault**: the repository, plus the local copy on the founder's computer. Activate the pre-commit check after cloning.

## AI

- [ ] **Claude account** with Claude Code: the cloud environment and its setup script, the account-level skills, the connectors (Supabase, Figma and others).
- [ ] **Scaleway**: the AI model account. Today a personal project, to move to the company. Note the key's expiry date (October 2027).
- [ ] **DeepL**: for pre-translating texts during development.

## Running the product

- [ ] **Hostinger**: the server in Frankfurt with Docker, the reverse proxy, the self-hosted GitHub runner, uptime monitoring, statistics and the watchdog. SSH access and the contract's renewal date.
- [ ] **Supabase**: the Staging project and the Beta project.
- [ ] **Domain** `complihub360.com` at GoDaddy, with its DNS entries for staging, beta, statistics and mail.
- [ ] **Google Workspace**: mailboxes and groups.
- [ ] **Resend**: transactional email, with its own subdomain.
- [ ] **Stripe**: the sandbox account, restricted keys on the server. Not live.
- [ ] **Nylas**: provider calendars, a sandbox shared by Staging and Beta.

## Design

- [ ] **Figma**, team "Team 360": the design system file "C360 – Design System" and the screens file "CompliHub-360". A full seat is needed for the AI connector.

## Testing

- [ ] Beta tester access (one password wall login per tester) and the test accounts, per the runbooks `beta-test-providers.md` and `beta-test-users.md`.

## Before you work alone

- [ ] Read Parts A to C of this handbook.
- [ ] Walk the user, provider and admin journeys on Staging with test accounts.
- [ ] Make one small change with the AI end to end, from request to vault log.
- [ ] Agree with the founder which design workflow applies.
- [ ] Agree who approves merges and rule releases from now on.
- [ ] Clean the vault of personal names if it is shared beyond the team.
