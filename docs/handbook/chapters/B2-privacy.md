---
id: b2-privacy
title: Privacy by architecture
part: B
lead: Protection that does not depend on good intentions, because it is built into the order of steps.
---

## The idea

Many products protect privacy with policies. CompliHub360 protects it with **order**: certain steps must happen before others, and if one fails, the next one does not run. The privacy rules are fixed and deterministic, and they always come *before* the AI.

:::diagram privacy
AI assistant: question → personal details removed by fixed rules → logbook entry (if it fails: stop, no AI call) → AI model in the EU → answer checked → user
Contact data: anonymous until booking → booking confirmed → logbook entry → provider sees only the agreed fields
:::

## Four rules that never bend

- **No raw data reaches an AI.** Only cleaned text may be sent.
- **Redaction is deterministic.** Personal details are found with fixed patterns, never with an AI model, so the result is predictable and testable.
- **Every boundary crossing is logged.** Storing data, sending cleaned text to the AI, deleting old data.
- **Customer documents and personal data never go into the repository.** Only into the runtime storage.

## What the redaction removes

Before any text goes to the AI, the API runs it through the redaction library in its strict mode. It removes: API keys and tokens, IBANs, card numbers, email addresses, phone numbers, invoice numbers, passport-like IDs, and names that follow cues such as a title or "Contact:".

:::callout warn A limit the code documents itself
A name standing alone, without such a cue, is not caught. This is the price of fixed rules: they are predictable, but not clairvoyant. The assistant's interface asks people not to enter personal details.
:::

## The logbook comes first

Before the first call to the AI, the API writes an entry: which area, how long the message was, whether redaction changed something, which model. **Not the message itself.** If that entry cannot be written, the API answers with an error and the AI is never called. This is called *fail-closed*: when in doubt, the door stays shut.

## Anonymous until booking

- Providers appear with a pseudonym. Only a random reference reaches the browser.
- Businesses also stay anonymous to providers.
- At booking, the business sees and confirms exactly which fields are shared.
- The provider receives them only after a log entry "lead revealed". A watcher repeats missing entries.
- Before the reveal, the provider's view drops name, email, phone, website and VAT ID.

## Documents and evidence

Provider evidence (register extracts, insurance) goes from the browser straight into a private storage bucket through a short-lived signed link, past the API. Reviewers open documents through links that expire after 10 minutes. **No document ever goes to an AI.** There is simply no code path for it.

## Where data lives

| Service | Purpose | Location |
|---|---|---|
| Hostinger | Server for website and API | Frankfurt |
| Supabase | Database, logins, files | Frankfurt (EU) |
| Scaleway | AI model | Paris (EU) |
| Stripe | Payments | Test mode only |
| Resend | Emails | Not stated in the repository |
| Nylas | Provider calendars | "EU region", which is London |
| EU VIES | VAT number check | European Commission |
| Plausible | Cookie-free statistics | On the own server |

## Deletion

Old API logs are deleted after 90 days, and the deletion itself is logged with a count. How long guest Risk Maps are kept on the server is still an open legal point. The screen says "kept for 30 minutes".

## Plan versus reality

An early architecture document describes five privacy **zones**, including separate vaults for raw and cleaned customer documents. That is the target picture. Today there is no upload of customer documents to the AI at all, and the storage package for those vaults contains placeholders only. What is built is the assistant's redaction and log, the staged reveal and the signed-link evidence storage.

:::say When someone asks "is my data safe?"
"The wizard asks no personal data, only business facts. Providers and businesses stay anonymous until a booking. The AI only ever sees text cleaned by fixed rules, and only after a log entry. Data is stored in Frankfurt, the AI runs in Paris."
:::

:::quiz
Q: What does "fail-closed" mean for the assistant?
A: If the log entry before the AI call cannot be written, the AI is not called at all.
Q: Why is redaction done with fixed rules and not with an AI?
A: Fixed rules are predictable and testable, and personal data must never pass through an AI to be detected.
Q: Do uploaded provider documents ever reach the AI?
A: No. They go into a private bucket via signed links and are only seen by human reviewers.
:::
