---
id: b3-ai
title: AI inside CompliHub360
part: B
lead: Where AI is used, where it is deliberately not used, and how it is kept honest.
---

## Less AI than people expect

The most important fact first: **the core of CompliHub360 uses no AI at all.**

| Feature | AI? | How it works instead |
|---|---|---|
| Wizard and suggested areas | No | Fixed rules with visible reasons |
| Risk Map | No | Deterministic rule engine |
| Matching and ranking | No | Fixed formula with facts |
| Prices and fees | No | Configuration tables |
| Redaction of personal data | No | Fixed patterns |
| **Assistant for questions** | **Yes** | Language model, with guard rails |

This is a choice, not a gap. A Risk Map has to be reproducible and explainable. The same answers must give the same map, and every row must say why it is there. A language model cannot promise that.

## The one AI feature: the assistant

The assistant answers questions about compliance areas inside the workspace. Before it answers, it **looks things up** (this is called RAG, "retrieval-augmented generation"):

- structured facts about countries and rules,
- the user's own Risk Map rows,
- a licensed VAT guide, cut into 438 searchable pieces. It is used as ground truth and never quoted word for word.

:::callout note Status
The assistant is **test only**. It appears only with a browser switch, answers only where the server has a model key, and has five free questions a day.
:::

## Which model, where

- **Provider:** Scaleway, a European cloud, in **Paris**.
- **Chat model:** Mistral Small 3.2, an open-weight model.
- **Search model (embeddings):** Qwen3-Embedding.
- Until October 2026 the product used Google Gemini. It was replaced because open models are cheaper, run in the EU, and the code stays independent of one vendor. Switching the model is configuration, not a rewrite.
- **No silent fallback.** If Scaleway does not answer within 20 seconds, the user gets an error, not an answer from a different model.

## Guard rails around the model

:::steps
Before | Personal details removed by fixed rules. Log entry written first, or no call.
Instructions | Rule 0 of the system prompt: "You are an AI assistant, not a lawyer, tax adviser or customs specialist."
After | Fixed checks on the answer: no leaked instructions, the right language, no invented dates or figures, no pressure wording.
Calm rewrite | If a worried question meets an urgent answer, the answer is rewritten calmly.
Never | A cut-off answer is never delivered.
:::

The model was chosen in a **DNA review**: twelve questions in four languages, judged by a person. Mistral Small beat a larger model on tone and honesty.

## Cost

Every call writes token counts, model and duration (never content) to a usage table. The admin cockpit shows the estimated cost against a monthly budget. List prices are cents per million words, so cost is not the risk. The risk is trust.

## AI in the development process

A different matter altogether: the **code** of CompliHub360 is written with an AI (Claude). That AI never touches customer data and never runs inside the product. Part C is about that work.

:::say When someone asks "what does your AI do?"
"One thing: it answers questions in the workspace. It looks up our facts first, sees only cleaned text, and says clearly that it is an AI and not a lawyer. The Risk Map and the matching use no AI. They are built by fixed rules you can check."
:::

:::quiz
Q: Which features use AI?
A: Only the assistant for questions. The wizard, Risk Map, matching, prices and redaction use fixed rules.
Q: Where does the AI model run?
A: At Scaleway in Paris, in the EU.
Q: What happens if the AI provider is down?
A: The user gets an error. There is no silent fallback to another model.
:::
