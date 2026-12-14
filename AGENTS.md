# Instructions for AI agents

Any AI model or coding agent working in this repository (Codex, Gemini, Copilot, Cursor, Claude or another) follows the same instructions:

### Start here: the owner gives a question's link or id

When the owner pastes a question bank link (`https://haranloga.github.io/locked/questions/#q=<id>`, or the older `#a=<id>`), a bare 10-character id like `88926597d5`, or the page's **Copy request** text, they want that question's full answer written (or improved, if it has one) and put live, end to end, with no commands for them to run. Do all of it:

1. **Get the id.** It is the part after `#q=` (or `#a=`; drop any `<section>/` in front). `node scripts/question-bank.cjs find <id or link>` prints its round and wording (in a fresh clone run `node scripts/question-bank.cjs fetch` first, which downloads the bank copy and the answers), or look in `question-bank/ledger.json` (a merged question names the id it repeats in its 5th field). Check `question-bank/answers.json`: an id listed there already has an answer, and the owner naming it is the go-ahead to improve it.
2. **Read the guides first:** QUESTION-BANK.md ("The owner's requirements", "Start here", "Writing or changing the answer to one question", "Diagrams") and ANSWER-GUIDE.md (every section, the checklists, "Accuracy and coverage review").
3. **Write it** in `question-bank-answers/<id>.md` in the private repo `haranloga/meganotes`, starting from `templates/question-bank-answer.md`: every section, diagrams as ```` ```diagram ```` blocks with `style icons` and only the shared icons and logos (`node scripts/qb-preview.cjs --list`), never new ones.
4. **Check it:** every figure and claim against official docs or papers, not memory; `node scripts/qb-preview.cjs <file>` to look at the diagrams (fix overlaps); `node scripts/question-bank.cjs answers --from <folder>` must pass; `scripts/qb-smoke.cjs` on the preview page (QUESTION-BANK.md, recipe 1). Never skip a check to save tokens (QUESTION-BANK.md "Quality safeguards"); if a fact can't be checked, drop it or list it as unchecked, and push only answers that passed.
5. **Save and put it live:** push meganotes, commit the updated `question-bank/answers.json` here and push it to `main`. The "Lock question bank" workflow then fetches, encrypts and publishes the answer by itself. Check that run's log, then tell the owner it is live.

Never commit question or answer text here (only inside the encrypted page), never ask for the password or a token, no em-dashes.

**Reaching meganotes.** The answers and the bank copy live in the owner's private GitHub repo `haranloga/meganotes` (answers in `question-bank-answers/<id>.md`, the bank in `question-bank-data/bank.json.gz`, on the branch named in `ANSWERS_REF` in `scripts/question-bank.cjs`, then `main`). A session reaches it with `git` and `gh` once the repo is attached to it: in Claude Code on the web, attach it with the add-repo tool (`mcp__claude-code-remote__add_repo`, repo `haranloga/meganotes`), then `gh repo clone haranloga/meganotes /tmp/mn -- --branch <ANSWERS_REF>`. Other tools need a GitHub login that can read and write that repo. If you can't reach it, say so plainly and ask the owner to give this session access; never guess an answer's text or write it anywhere else. Push to meganotes only what the owner's request needs (answer files, the bank snapshot), on that branch, and never delete anything there you didn't create.

New questions never arrive by themselves. When the owner asks to update the bank, or for more questions ("Add 10 more questions to every set"), follow QUESTION-BANK.md "Monthly update" or "Adding more questions to every round" (`update --more N`, then review against the quality bar).

The guides:

- **[CLAUDE.md](CLAUDE.md)**: how the site is built and deployed, and the rules for everything in it (writing posts, locked pages, the study tools). Despite its name it is for every agent.
- **[QUESTION-BANK.md](QUESTION-BANK.md)**: the interview question bank at `/locked/questions/`. Read its "The owner's requirements" (what the owner asked for, kept here so it outlives any chat) and "Start here" before writing a full answer for a question link or id (`/locked/questions/#q=<id>`), updating the bank, or adding a question from a real interview. Answers live in the private repo `haranloga/meganotes`, and GitHub locks and publishes the page by itself (workflow "Lock question bank"), so the owner never runs commands and you never need the password.
- **[ANSWER-GUIDE.md](ANSWER-GUIDE.md)**: how to write a high-quality full answer, section by section, with good and weak examples and a checklist for each. Read it before writing or improving any answer in the question bank, and start from `templates/question-bank-answer.md`. Reuse the icon library, logos, page design and preview commands that exist (QUESTION-BANK.md, "Reuse, don't rebuild"); never make them again.
- **[WRITING-GUIDE.md](WRITING-GUIDE.md)** and **[TLDR-GUIDE.md](TLDR-GUIDE.md)**: writing blog posts and weekly TL;DRs.

Rules that apply everywhere: never commit anything from `private/`, never print or ask for a password, token or `.env` value, and never use em-dashes in text you write.
