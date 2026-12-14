# Interview question bank

This is the guide for the question bank page, `/locked/questions/`. If you are a Claude session that was asked to update the question bank and you know nothing else about it, this file is enough: read it top to bottom, then follow "Monthly update".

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
❯ node scripts/question-bank.cjs build --password-file private/courses.password.txt
```

- `fetch` takes the newest daily backup of meganotes (the `app-backups` release of `haranloga/meganotes`, read with `gh`) and writes `private/question-bank/bank.json`. Use `--url http://localhost:3000` instead when meganotes runs on this computer, or `--zip <file>` for a backup you downloaded.
- `update` ranks everything again and writes the ledger: new questions that rank inside a round's top 100 come in (at most 25 a round a month), and new role picks fill roles that have fewer than 30. Run it with `--dry-run` first to see the counts.
- `review` writes `private/question-bank/review.md`: every question on the page by round, with its id. Read it to find repeats and misfiled questions.
- `same A B` records that A is another wording of B, `move` files a question under another round, `drop` takes one off the page. Each is saved in `question-bank/review.json` and holds every month after. Run `update` after `same` so the ledger records it.
- `build` writes the encrypted page. It needs the library password file, which exists only on the owner's computer, and refuses any password that does not open the library.

## Monthly update

The owner updates the question banks in meganotes, then asks: "Update the interview question bank on haranloga.github.io by following QUESTION-BANK.md".

1. `git pull`, then `node scripts/question-bank.cjs fetch`. Check that the date of the backup it names is after the owner's update; if not, ask them to run a backup in meganotes or use `--url`.
2. `node scripts/question-bank.cjs update --dry-run`, then `update`.
3. `node scripts/question-bank.cjs review` and read the new questions (they have this month's date in the ledger). Merge repeats with `same` (also across rounds and sections: then they share one mark), fix rounds with `move`, remove junk with `drop`, then `update` again.
4. Commit `question-bank/` and push. This holds only ids, so it is safe anywhere.
5. The page itself has to be locked with the library password. In a cloud session that has no `private/courses.password.txt`, stop here and tell the owner to run the steps below on their computer. Do not ask them for the password.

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
- **The library password is rotated**: `scripts/rotate-password.cjs` re-encrypts this page with the others.
- **Progress** (practised, nailed, starred) is kept in the reader's browser under `qb:state`, by id, and goes with backup and sync like other notes. It survives updates because ids don't change, and it is shared across sections and rounds by the progress id.
