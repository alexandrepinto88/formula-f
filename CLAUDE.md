# Fórmula F

Browser racing game, version 2 of a pilot. Read `docs/SPEC.md` before doing anything, then `docs/PROGRESS.md` to see where the work stopped.

**Version 2 is finished** (24 December 2026). Here only bugs that the owner reports are fixed. For version 3 read `docs/V3_START_HERE.md` first.

- Screen text in Brazilian Portuguese. Code, comments, commits and docs in English.
- Talk to the owner in Brazilian Portuguese. He is not a developer: plain words, short, no jargon without a one-line explanation.
- Work one stage at a time (SPEC section 7). Publish, send him the link, wait for his go-ahead before the next stage.
- Public repository: no personal information, no brands.
- Never touch version 1: not its repository, not its site, not its `f1.*` browser storage keys. `legacy/` is read-only reference.
- The site is served by GitHub Pages from `main`, as is. What is pushed to `main` is live in about a minute, so test first.
- Subagents: use them for research and for independent review or QA. Write the engine in the main conversation.
- QA routine: SPEC section 8. Start it only when the owner says he is happy ("beleza, tô ok") or asks for it ("roda o QA").
- At the end of each stage, update `docs/PROGRESS.md`: what is done, what is next, decisions, known problems. A new conversation must be able to continue from that file alone.
