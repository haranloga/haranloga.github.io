# Interview question bank

This is the guide for the question bank page, `/locked/questions/`. It is written for any AI model or person who knows nothing else about it (Claude, Codex, Gemini, Copilot or anyone): this file is enough. Read "Start here", then the part for your task.

## Start here

**What it is.** A password-protected study page on the owner's public blog (haranloga.github.io, a static site built with blargh and deployed by GitHub Pages). It lists the best interview questions per round, taken from the owner's question banks in their private app **meganotes** (GitHub repo `haranloga/meganotes`). Some questions have a full study answer. Everything readable stays private: the page is encrypted, and the answers and the bank copy live only in the private meganotes repo.

**What you need.** Write access to both repositories through `git` and `gh` (GitHub CLI), and Node.js. You never need the library password: GitHub locks the page (see "Locking on GitHub"). Never ask the owner for the password or a token, and never give them commands to run.

**Which task?**

| The owner says | Do this |
| --- | --- |
| Pastes a link `.../locked/questions/#q=<id>`, an id like `88926597d5`, or the page's **Copy request** text ("Question bank question <id> (<link>): "<question>". Write its full answer...") | "Writing or changing the answer to one question" |
| "Write answers for the next rounds" or similar | The same, for each question they name or, if none, the round's first unanswered question (see "Which questions get answers first") |
| "Update the interview question bank" | "Monthly update" |
| "I was asked this in an interview, add it" (a custom role or a new question) | "Adding a question from a real interview" |
| The page didn't update, or the Lock question bank run failed | "Locking on GitHub" |

**The rules that matter most**

1. Question text and answer text are never committed to haranloga.github.io except inside the encrypted page. Only ids, rounds, dates and hashes go into its git.
2. Never rewrite an answer listed in `question-bank/answers.json` unless the owner asks for that exact question by id or link.
3. No question twice: the same question in two rounds or sections is one question with one id and one progress mark.
4. Only quality questions come in (see the quality bar in "Monthly update").
5. Plain English, no em-dashes, in everything you write here.
6. Never delete anything in meganotes that you didn't create (its own CLAUDE.md, rule 1).

The owner's request, which this follows:

- One section per interview round, each with its top 100 questions (the most asked and best), in this order: Coding, CS Fundamentals, System Design, Behavioral, Linux & Networking, ML System Design (AI agents, LLM and other modern questions first), Security, Troubleshooting, CI/CD & IaC, Cloud, Kubernetes, Security Design, Incident Response, AI Security, Observability, Threat Modeling, Secure Code Review, AI / LLM, HR, Customer Scenario, LLD, Decomposition, OOP, Take-home / Presentation, Learning, Other.
- Inside each round, a role can be picked (for example Coding for a Software Engineer), and every question shows the roles and companies that asked it.
- A second section, **AI engineer**, with AI questions first.
- No question twice. A record of what was added and what was not, so each month adds only what is new.

## Where things are

| What | Where | In git? |
| --- | --- | --- |
| The questions (source) | meganotes, keys `interview-prep:company-bank` and `interview-prep:ai-companies` | No (meganotes) |
| A copy of them for this work | `private/question-bank/bank.json` | No: `private/` is git-ignored |
| The script | `scripts/question-bank.cjs` | Yes |
| The record of every decision | `question-bank/ledger.json` | Yes: ids only, no question text |
| Manual decisions (repeats, moves, removals) | `question-bank/review.json` | Yes: ids only |
| The page (encrypted) | `src/locked/questions/index.html` | Yes: ciphertext only |
| The page's code | `src/qbank.js`, `src/_css/qbank.css`, a hook in `src/components.js` (`data-qbank`) | Yes |

The site is public. Question text is the owner's research and goes into git **only inside the encrypted page**. Never commit `bank.json`, `review.md` or any other file with question text in it, and never print the library password.

## How a question is identified

Each question gets an id: the first 10 hex characters of the sha256 of its key. The key is `lc:<slug>` for a LeetCode problem, otherwise its text lowercased with punctuation and extra spaces removed (`keyOf` in the script). Wordings that differ only a little are grouped as one question (`coreOf`: shared words after dropping filler words); the group is known by its best member's id, and the others are recorded as repeats of it.

**One question, one progress id, everywhere.** A question appears once per section, and a mark (practised, nailed, starred) made in one place shows wherever the same question appears: in any round of All rounds and in AI engineer. `globalPartition` decides what counts as the same question, over both banks at once:

- the same id (same text, or the same LeetCode problem);
- the same wording under another key (a LeetCode problem and a candidate's report of it);
- small rewordings within the same round (`coreOf`, the fuzzy rule);
- across rounds, only the exact same meaning words (at least two), because fuzzy matching across rounds chains unrelated questions together;
- every `same` pair in `review.json`, from either section (a `same` holds in both).

Each group's progress id is the id of its most asked wording. The page stores marks under it, so the question in Coding and the copy in the AI engineer section share one mark. When a section shows the question under another id, the ledger keeps the progress id as a 6th field, and the page also carries the other ids of the group (`al`), so a mark saved under an old id moves to the progress id the first time the page opens. Never drop that sixth field, and never change how the progress id is chosen without mapping old ones in the same commit.

## The ledger

`question-bank/ledger.json` has one entry per id, per section (`main` is All rounds, `ai` is AI engineer):

```text
"id": [status, round, month, reason, id it repeats, progress id]
```

The progress id is only there when it differs from the entry's own id (see above).

- `added`: on the page. Reason `""` means it is in the round's top list; reason `role` means it is a **role pick** (below).
- `left`: seen but not added. Reason `below-cut` (asked less often than what is on the page), `unclear` (too short or vague to practise) or `removed-by-review`.
- `removed`: was on the page and was taken out with `drop`.
- `repeat`: another wording of the question named in the last field.

`runs` lists every update: month, date, which backup, and how many were added. Nothing is ever deleted from the ledger. A question once added stays added (it is never pushed out by newer ones), so the page only grows.

**Role picks.** The top 100 of a round is mostly asked of the biggest roles. So that picking a smaller role still gives a full list, each role also gets its own best 30 questions in each round (`PER_ROLE`). Those extra questions are added with reason `role`: the page shows them only when that role is picked, and they never count toward the 100. If one later ranks inside the round's top 100, it becomes an ordinary top-list question.

## How questions are ranked

Score (higher first), in `analyse`:

- how many companies asked it (log scale), plus a bonus by kind: reported by candidates or LeetCode 3, interview guide 2, practice question 1;
- how recently it was asked, how often (`freq`), and whether it is marked must-know;
- a bonus when the wording fits the round (`TOPIC`), and for knowledge rounds a small bonus for explain/what/why questions and a penalty for build tasks filed there (`CONCEPT_ROUNDS`).

In the AI engineer section, and in the ML System Design and AI / LLM rounds, AI questions come first. Behavioural-sounding questions in technical rounds are moved to Behavioral (`BEHAV_RE`).

## Practising coding questions

Every coding question (the Coding round, or any question with a LeetCode link) has a **Practise** button.

- **One of the NeetCode book's problems** opens that book's page, so the code, approach notes, AI chats and re-solve schedule stay in one place. `build` finds them from the folder names under `src/locked/neetcode*/` (`004-two-sum` is LeetCode's `two-sum`): by the question's LeetCode link in any round, or by its title in the Coding round only (a title like "Design Twitter" is also a system design question). The page path goes in the question's `nc` field, inside the encrypted page. Marks are shared both ways: Practised or Nailed here records With hints or Solved in the book (`nc:<book>`), and a re-solve recorded on the book's page shows here. Whichever was marked last wins. Taking a mark off here leaves the book's history alone.
- **Any other coding question** opens a practice view on the same page (`#c=<section>/<id>`), built by `src/qbank.js` around the NeetCode tools in `components.js`: `window.__nc.chapter(main, "questions", {slug: <progress id>, title}, {practice: true, link})` gives the Code editor, Hint and My approach bar, and the same editor, AI help and notes. Saved code, chats and notes use the book name `questions` (`ncode:questions:<id>`, `ncchat:questions:<id>`, `ncnote:questions`), keyed by the progress id, so the same question in both sections shares them. Its marks are the question bank's own.

The question text for the practice view is only the question's own title and facts from the encrypted page. Nothing about a question is committed outside it.

## Full answers

A question can have a full answer: tap it (Read answer, or the title) and it opens as a study page at `#q=<id>` (older links `#a=<id>` and `#a=<section>/<id>` still work). The page has the interviewer's own wording first, then how to approach it, the answer with diagrams where they help, the spoken answer, follow-ups with answers, related questions, points that score extra and mistakes to avoid. Each part is a section that folds, with a sticky row of chips to jump between them, Test yourself (folds everything but the question), Ask AI and notes on any sentence (kept per answer under `/locked/questions/a/<id>/`), and the same Practised, Nailed and Star marks as the list.

### Every question has its own link

Every question in every round and section opens on its own page at `/locked/questions/#q=<id>`, where `<id>` is its 10-character progress id. Tap the question's title, or **Link** on its card to copy the link. The id is the same wherever the question appears (any round, All rounds or AI engineer), it never changes, and a question merged into another (`same`) still opens through its old id. A question with a full answer opens that answer; one without opens a page with the question, Ask AI about it, notes, the marks, and a **Copy request** box: a ready message for Claude with the id, the link and the question, to have its answer written. On an answered question the same box asks Claude to change the answer. Notes and AI chats are kept per id, so the ones made before an answer exists are still there after. Older `#a=<id>` links work the same way.

### Where answers live

| What | Where | In git? |
| --- | --- | --- |
| The answers (source) | `question-bank-answers/<id>.md` in the private repo `haranloga/meganotes` | Only there (private) |
| A local copy for the build | `private/question-bank/answers/` | No: `private/` is git-ignored |
| The record of which ids have answers | `question-bank/answers.json` | Yes: ids, round, date and a short file hash only |
| The renderer | `scripts/qb-answers.cjs` (Markdown) and `scripts/qb-diagram.cjs` (diagrams) | Yes |

Answer text reaches this repository only inside the encrypted page. `fetch` downloads the answer files with `gh` (from the branch in `ANSWERS_REF`, then `main`; `--answers-ref <branch>` for another one, `--no-answers` to skip) and replaces the local copy only when every file came down. `build` refuses to run when `answers.json` lists an id whose file is missing, so a page is never locked without answers it had before.

### Writing or changing the answer to one question

The owner points at a question by its link (`/locked/questions/#q=<id>`, or the older `#a=<id>`) or by its 10-character id, usually by pasting the request the page's **Copy request** button makes. That id is the progress id: the same in every round and section the question appears in. If the id isn't found, look it up in `question-bank/ledger.json` (a merged question's entry names, in its 5th field, the id it repeats, and its 6th field is the progress id).

1. `node scripts/question-bank.cjs find "<words from the question>"` gives the id, round and full wording if only the words are known.
2. Read `question-bank/answers.json`. **An id already listed there has an answer: change it only when the owner asks for that question by id or link.** Never rewrite an answer as part of another task or a monthly update.
3. Write or edit `question-bank-answers/<id>.md` in meganotes (on the branch the session may push to), then `node scripts/question-bank.cjs answers --from <that folder>` checks every file and records it in `answers.json`.
4. Push meganotes, then commit `question-bank/answers.json` here and push it to `main`. That push starts the "Lock question bank" workflow, which fetches the answers and locks them in (see "Locking on GitHub"). Give the owner no commands to run.

After the push, check the Lock question bank run (`gh api "repos/haranloga/haranloga.github.io/actions/workflows/lock-question-bank.yml/runs?per_page=1"`). Its log says how many full answers the page holds. Then tell the owner the answer is live (a reload shows it).

### Which questions get answers first

The owner asked for one answer per round first, in round order, starting with each round's top question, then the code editor's AI help, then more answers. `question-bank/answers.json` shows which rounds have one (its second field is the round). For a round with none, take its first question on the page (the ledger's `added` entries of that round, ranked as the page ranks them; `review` lists them in order). If the top question repeats one that already has an answer in another round (for example ML System Design's top question is the same fraud system as System Design's), take the next one and say why.

### What a great answer looks like

The owner studies from these, so each one is a complete lesson, not a summary:

- **How the interviewer asks it**: the scenario exactly as an interviewer would say it in the room, with numbers, constraints and context, in a quote. Then two or three other phrasings, then "What they are really checking".
- **How to approach it**: a timed plan (a table of minutes, step, what you say) and one `[!tip]` with the opening line that impresses.
- **The answer**: numbered subsections, tables for comparisons, real commands, code or config where they make it concrete, `[!note]` and `[!warn]` callouts. Accurate and current: name real tools, standards and limits, and don't invent numbers.
- **Diagrams** for System Design, Security Design, Threat Modeling, ML System Design, Incident Response, Troubleshooting, Decomposition and LLD, and anywhere a picture beats words. Put each where it helps (one for the whole system, more for the hard parts), not all at the end. Check that labels don't overlap: render it (see "Diagrams") and look at it.
- **The spoken answer**: what to say out loud in two to three minutes, in the first person.
- **Follow-up questions**: five or six that interviewers really ask next, each with a short, exact answer.
- **Related questions**: copied word for word from the bank (`find "<words>"` shows the exact text), so the page links them.
- **Cross-cutting points that score extra** and **Mistakes to avoid saying**: short bullets.
- Behavioral and HR answers give a template and a clearly marked example. Never invent facts about the owner.

### Adding a question from a real interview

New questions enter only through meganotes, so ids and the dedupe stay right:

1. The owner adds the question in meganotes: Interview prep, Company question bank, the company's card, with its round and role (**+ Role** adds a custom role, such as one they interviewed for). If the owner asks you to do it, use meganotes' own tools as its RUNBOOK describes (section 13, Company Question Bank), never by editing its data by hand.
2. Once meganotes has made its next backup, follow "Monthly update" (it can run any day, not only monthly). The question comes in as a role pick for its role, or in the round's top list if it ranks there, and gets its id. If it is another wording of a question already on the page, it joins that question with `same`.
3. If the owner wants its answer, write it as in "Writing or changing the answer to one question".

### The answer file

```markdown
---
id: 88926597d5
round: System Design
question: Design a system for detecting fraudulent transactions.
level: Mid to senior backend, ML or platform engineer
time: 45 to 60 minutes
updated: 2026-12-14
---

## How the interviewer asks it
## How to approach it
## The answer
## The spoken answer
## Follow-up questions
### First follow-up question
Its answer.
## Related questions
- One related question per line
## Cross-cutting points that score extra
## Mistakes to avoid saying
```

Only "How the interviewer asks it" and "The answer" are required; leave out a section that does not fit the round (a coding question has no spoken answer, an HR question no diagram). Rules the check enforces: the id matches the file name and is a known question, nothing comes before the first `##`, no section twice, every follow-up has an answer, no `<script>` or other active HTML.

- **How the interviewer asks it**: the full question as said in the room, in a quote, with the numbers and constraints they give, then other phrasings and what they are checking. Never only a title like "Two Sum".
- **Callouts**: a quote starting `[!tip]`, `[!note]`, `[!warn]`, `[!key]` or `[!say]` becomes a coloured box.
- **Code**: fenced blocks with a language, as in posts. They get colours and a Copy button.
- **Related questions**: written as they appear in the bank, so the page can link each one to its answer or round.
- Write in plain English, no em-dashes. Flashcard-style questions inside an answer follow the "always advanced" rule in CLAUDE.md.

### Diagrams

A fenced block with the language `diagram` is drawn at build time as an SVG that follows light and dark mode and opens full screen with pinch zoom, drag and the + and − buttons. Put each one in the section where it helps, not all at the end.

```text
title The whole system: what this diagram shows
grid 255 135                         (column width and row height, px)
node pay 1,1 "Payment API" icon=card color=blue sub="authorization" w=1
group purple "Decision path" fraud fs
edge pay <-> fraud "score" via=h bend=0.5 ao=0 bo=0 color=red
note 0,3 "A short note"
```

- `node id col,row "Label"` with optional `sub=`, `icon=`, `color=` and `w=` (columns wide). Columns and rows may be decimals.
- Edges: `->`, `<->`, `~>` (dashed, async) and `<~>`. `via=h` or `via=v` picks the first leg, `ao`/`bo` shift where it leaves or meets a box (px), `bend` moves the elbow.
- Colours: blue, green, orange, purple, red, teal, gray, pink, amber, indigo.
- Icons: users user attacker analyst globe dns lb server app api gateway db cache queue stream worker storage cloud cdn lock shield key chart alert model graph vector function container doc log phone card rules search mail firewall dashboard clock flag layers bank lab code terminal network bug eye agent tool check x.

A mistake in a diagram stops `answers` and `build` with the file and line. To look at the diagrams before pushing, run `node scripts/qb-preview.cjs <answer.md>`: it writes one SVG per diagram and an HTML page showing them to `private/question-bank/preview/` (git-ignored). Fix overlapping labels and crossing lines by moving nodes (decimal rows and columns help), shortening `sub=` text, or dropping an edge in favour of a `note`.

## Commands

Run from the repository root.

```terminal
❯ node scripts/question-bank.cjs fetch
❯ node scripts/question-bank.cjs update --dry-run
❯ node scripts/question-bank.cjs update
❯ node scripts/question-bank.cjs review
❯ node scripts/question-bank.cjs status
❯ node scripts/question-bank.cjs find "design a rate limiter"
❯ node scripts/question-bank.cjs same main:1d4e7cf44d main:5c96cf61b1
❯ node scripts/question-bank.cjs move main:fa14d91e13 "CI/CD & IaC"
❯ node scripts/question-bank.cjs drop main:0123456789 --reason "not an interview question"
❯ node scripts/question-bank.cjs answers --from ../meganotes/question-bank-answers
❯ node scripts/question-bank.cjs build --password-file private/courses.password.txt
```

- `fetch` takes the newest daily backup of meganotes (the `app-backups` release of `haranloga/meganotes`, read with `gh`) and writes `private/question-bank/bank.json`. Use `--url http://localhost:3000` instead when meganotes runs on this computer, or `--zip <file>` for a backup you downloaded. It also downloads the full answers from meganotes (see "Full answers").
- `fetch --snapshot` reads the bank from `question-bank-data/bank.json.gz` in meganotes instead of the backups release (the workflow does this). `snapshot --to <meganotes folder>` writes that file from the current `bank.json`; commit and push it in meganotes after every `update`.
- `answers --from <folder>` checks answer files and records their ids in `question-bank/answers.json`.
- `update` ranks everything again and writes the ledger: new questions that rank inside a round's top 100 come in (at most 25 a round a month), and new role picks fill roles that have fewer than 30. Run it with `--dry-run` first to see the counts.
- `review` writes `private/question-bank/review.md`: every question on the page by round, with its id. Read it to find repeats and misfiled questions.
- `same A B` records that A is another wording of B, `move` files a question under another round, `drop` takes one off the page. Each is saved in `question-bank/review.json` and holds every month after. Run `update` after `same` so the ledger records it.
- `build` writes the encrypted page. It needs the library password file, and refuses any password that does not open the library. `--skip-unchanged` leaves the page alone when its questions and answers are the same as last time (the build date and the backup's name don't count), so the workflow makes no empty commits.

## Monthly update

The owner updates the question banks in meganotes, then asks: "Update the interview question bank on haranloga.github.io by following QUESTION-BANK.md".

1. `git pull`, then `node scripts/question-bank.cjs fetch`. Check that the date of the backup it names is after the owner's update; if not, ask them to run a backup in meganotes or use `--url`.
2. `node scripts/question-bank.cjs update --dry-run`, then `update`.
3. `node scripts/question-bank.cjs review` and read the new questions (they have this month's date in the ledger). Merge repeats with `same` (also across rounds and sections: then they share one mark), fix rounds with `move`, remove junk with `drop`, then `update` again.

   **Quality bar for new questions.** Every question that comes in must be worth knowing for a real interview: one that companies actually ask (or a clear, well-known variant of one), specific enough to answer, and not already on the page in other words, in any round or section. `drop` anything that is a fragment, a heading, a quiz or trivia item, a vague prompt ("tell me about Kubernetes"), a company-internal detail, or a near copy of an existing question; merge near copies with `same` so they share one mark. Fewer good questions beat a full round: leave a round short rather than pad it.

   Never change or replace a question that already has a full answer (`question-bank/answers.json`) during an update.
4. `node scripts/question-bank.cjs snapshot --to <meganotes folder>`, then commit and push `question-bank-data/bank.json.gz` in meganotes (branch in `ANSWERS_REF`). The workflow locks the page from this copy, so do it before the next step.
5. Commit `question-bank/` and push to `main`. This holds only ids, so it is safe anywhere.
6. The push starts the "Lock question bank" workflow, which locks the page and deploys it (see "Locking on GitHub"). Check that the run succeeded. Never ask the owner for the password, and don't give them commands to run unless the workflow can't run.

## Locking on GitHub

`.github/workflows/lock-question-bank.yml` does the locking, so nobody runs `fetch` and `build` by hand. It runs on every push to `main` that changes `question-bank/` or the question bank scripts, and from the Actions tab (**Lock question bank**, **Run workflow**). It reads the bank snapshot (`fetch --snapshot`) and the answers from meganotes, runs `build --skip-unchanged`, commits `src/locked/questions` to `main` when it changed and starts the deploy. It never runs for pull requests, and it commits nothing else.

It needs two repository secrets, which only the owner adds (Settings, Secrets and variables, Actions, New repository secret). Never ask for either in a chat, and never print them.

| Secret | What it is |
| --- | --- |
| `QB_PASSWORD` | The library password, exactly as in `private/courses.password.txt` |
| `MEGANOTES_TOKEN` | A fine-grained personal access token: owner `haranloga`, only the repository `meganotes`, Repository permissions, Contents: Read-only. It reads the bank snapshot and the answers. (Read-only can't see the backups release, a draft, which is why the workflow uses the snapshot.) |

The password is written to a file in the runner's temporary folder with owner-only permissions and deleted at the end of the step; GitHub also hides secret values in the logs. When a run fails with "That password does not open the library", the secret is out of date (after a password rotation, for instance). When `fetch` fails, the token has expired or lost access to meganotes: make a new one and replace the secret.

The workflow only locks the question bank. Notebooks and books (`protect.cjs`) are still locked on the owner's computer, because their sources live only in `private/`.

### By hand, if the workflow can't run

On the owner's computer, in the repository:

```terminal
❯ git pull
❯ node scripts/question-bank.cjs fetch
❯ node scripts/question-bank.cjs build --password-file private/courses.password.txt
❯ git add src/locked/questions question-bank
❯ git commit -m "Question bank: lock this month's page"
❯ git push
```

One command per line, so the steps work in Windows PowerShell 5 too (it does not accept `&&`). Commit only `src/locked/questions` (the encrypted page) and `question-bank` (the ledger, ids only). Never `private/`.

`fetch` needs `gh` signed in (or `--url http://localhost:3000` with meganotes running). Pushing to `main` deploys the site.

## If something changes

- **Fields in the bank change** (meganotes renames `tag`, `askedBy` and so on): adapt `stateFromBackup`, `kindOf`, `askedLabel` and `analyse` in the script. The ids come from the question text, so the ledger stays valid.
- **A new round appears**: add it to `ROUND_ORDER` (and `AI_ROUND_ORDER`) where the owner wants it. A round not listed is still shown, after the listed ones.
- **The key function changes**: every id changes, so the ledger no longer matches. Don't change `keyOf` or `normText`; if you must, map old ids to new ones in the same commit.
- **The library password is rotated**: `scripts/rotate-password.cjs` re-encrypts this page with the others. Update the `QB_PASSWORD` secret too, or the workflow stops with "That password does not open the library".
- **Progress** (practised, nailed, starred) is kept in the reader's browser under `qb:state`, by id, and goes with backup and sync like other notes. It survives updates because ids don't change, and it is shared across sections and rounds by the progress id.
