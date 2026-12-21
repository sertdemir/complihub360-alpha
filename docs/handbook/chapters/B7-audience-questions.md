---
id: b7-audience-questions
title: Questions from the audience
part: B
lead: Short, honest answers to the questions an IT-minded audience asks. Keep this open while you present.
---

## The product

### Is this legal advice?
No. CompliHub360 shows what may apply and why, with sources, and connects you with verified professionals. The advice comes from them, under their own professional liability.

### How do you know the rules are right?
Every rule is written as code with an official source, and each released rule records who reviewed it and when. A domain reviewer releases rules. Drafts stay invisible to normal users. A weekly job compares VAT rates with the EU's official database.

### Which countries do you cover?
Eight markets are assessed: Germany, France, Italy, Spain, the Netherlands, the UK, the US and Türkiye. Any other country can be named. It is then marked "not assessed yet", which is not a finding that nothing applies, and users can request it.

### What if my answer is "I don't know"?
Then it stays open. Almost every question has "Not sure", and the Risk Map shows such rows as "Not clear yet" rather than guessing.

### How long does it take?
About two minutes to a first Risk Map, longer with more areas. No account needed.

### Can I keep my Risk Map?
As a guest it is kept for 30 minutes. With a free account it is saved, can be edited and exported as a PDF.

### What does it cost?
Nothing for businesses. Providers pay a plan and a fee per booked lead.

## Providers and fairness

### How are providers verified?
Per service and per country, by a person, against evidence: register extract, VAT number checked live with the EU, liability insurance, and a professional licence where the area is regulated. Expired evidence removes a provider from results automatically.

### Can a provider pay to rank higher?
No. Plan and payment are not inputs, and automated tests prove it. There is one "Verified" level, no premium badges.

### Why are providers anonymous?
So you compare by fit and facts, not by brand. Both sides see each other's name only when a booking is confirmed.

### How many providers are there?
In the beta, all providers are test accounts, answered by a person on the team. Real providers join after launch.

### What if a provider does not show up?
It counts as an incident. Three in 90 days pause their bookings automatically. They can appeal once, and a person decides.

### What if I do not show up?
The provider may report it. You are never blocked automatically. If you do not rebook within 14 days, the provider gets part of the fee back as credit.

## Data and privacy

### What data do you collect in the wizard?
Business facts only: what you sell, to whom, where, how. No names, no personal details.

### Where is my data stored?
Website, API and database in Frankfurt. The AI model runs in Paris.

### Does the AI see my data?
Only text you type into the assistant, and only after personal details are removed by fixed rules and a log entry is written. If the log fails, the AI is not called.

### Do you sell data?
No. The business model is provider plans and booking fees. Nothing else.

### Do you use cookies for tracking?
Statistics run on a cookie-free tool hosted on the own server.

### What does the provider learn about me?
Nothing before the booking. After it, only the fields you confirmed: company name, email, your message and the topic.

## Technology

### What is it built with?
A React web app, one Node.js API, a Postgres database at Supabase, and a rule engine written in TypeScript. Hosted on a server in Frankfurt with Docker.

### Why not microservices?
They were planned early on and dropped. One API is simpler to run, test and reason about for a small team. The empty folders are still in the repository.

### Why is the Risk Map not built with AI?
Because it must be reproducible and explainable. The same answers must give the same map, and every row must say why.

### Which AI model do you use, and why?
Mistral Small 3.2 at Scaleway in Paris. Open-weight, EU-hosted, cheaper, and it did best in a DNA review of tone and honesty. Switching models is configuration.

### How do you test?
About 2,600 automated tests, 36 database test files and end-to-end tests. Sixteen checks run on every change before a person approves it.

### Is the code open source?
The repository is public on GitHub. There is no open-source licence decision documented, so treat it as "visible", not "free to reuse".

### How do you deploy?
Merging into the main version updates Staging automatically. Beta is updated by hand with a chosen version. There is no live environment yet.

### What happens when something breaks at night?
A watchdog on the server checks every five minutes and sends an email on change. A check from outside runs twice a day.

## Team and status

### Who builds this?
One founder working with an AI coding assistant, and a co-founder who reviews the compliance content and tests every beta build.

### Is the code written by AI?
Mostly, yes, under the founder's direction and approval. Guard rails, automatic checks and a written DNA keep it on track. Part C of this handbook explains how.

### When do you launch?
After the company is founded, the legal texts are cleared, payments are switched to live and the first real providers are verified. No date is promised.

### What is the biggest risk?
Dependence on very few people: one person approves every change, one person reviews the content. This handbook is part of reducing that.

### What is next after launch?
Monitoring and alerts for thresholds and deadlines, then infrastructure for larger companies.

:::callout tip When you do not know the answer
Say so, and offer to follow up. "I don't know, I'll find out" is the DNA in action: uncertainty is never hidden behind confident language.
:::
