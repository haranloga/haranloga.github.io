# Interview question bank

This is the guide for the question bank page, `/locked/questions/`. It is written for any AI model or person who knows nothing else about it (Claude, Codex, Gemini, Copilot or anyone): this file is enough. Read "Start here", then the part for your task.

## The owner's requirements (read first)

The owner asked for all of this in a chat on Dec 14, 2026, and asked that it be written here so it holds after that chat is gone. Every change to the question bank keeps to it.

1. **Colourful answer pages.** Each part of an answer has its own colour and icon, readable in light and dark mode.
2. **Learn by doing.** "Try it first" before the answer shows, follow-ups you tap to reveal, key takeaways, and a self-check quiz on every full answer.
3. **Real diagrams in one style.** Diagrams use only the shared icon library (`scripts/qb-icons.cjs`) and logos (`scripts/qb-logos.json`) in the new illustrated style (`style icons`). Official cloud and product logos stay unchanged, and only where their licence allows; a service with no logo gets the nearest generic icon (see "Diagrams"). Every diagram in every answer is in this style: none stays in the old boxes-only look.
4. **Reuse, don't rebuild.** Use the icon pack, the answer template, the preview and test scripts that exist ("Reuse, don't rebuild"), to save time and tokens. Never redraw icons or restyle one answer on its own.
5. **Draw on diagrams.** The S Pen (and a mouse) draws on every diagram, with an eraser that rubs out just the part you touch or whole strokes (the S Pen's side button and eraser end too), undo and redo, a highlighter, line, arrow, box, circle and text, colours and sizes, and Clear all that Undo brings back. Drawings are saved with your notes (encrypted, synced, in backups), and the tools say when they are saved.
6. **Pen, notes and swipe on every locked page.** Every `/locked/` page, the question bank included, has the Pen (write on the page), the Paper tab (rough sheets that slide in from the side with a swipe) and, where there is a next and previous page, swipe between them. See CLAUDE.md ("Pen and Paper on every locked page") and "Pen, Paper and swipe on the whole page" below.
7. **Easy to read.** Text and diagram labels are large enough on a phone and a tablet, in portrait and landscape (the floors are in "Changing the answer page, step by step").
8. **Accurate, clear and complete answers.** Every answer is correct, clearly explained and covers all or most of what matters for its topic. Check figures, limits and claims against reliable sources (official documentation, the original papers or well-known engineering write-ups), not memory, and fix errors and gaps when you find them. ANSWER-GUIDE.md has the checklist ("Accuracy and coverage review").
9. **Document everything.** Anything new about the page, the answers or how to do a task goes into this guide, ANSWER-GUIDE.md or CLAUDE.md in the same change, so a model starting cold can do it.
10. **Going live.** The owner looked at a preview before the first redesign went live, then asked to put it live. Changes go live by pushing to `main` once the checks pass (see "Putting a change live"); the owner never runs commands.
11. **Ask AI about a diagram, and put the answer on it.** Every diagram has an Ask AI button that sends the diagram as text (its boxes, groups, arrows and notes), so the AI explains what the diagram really shows. Picked sentences of the answer go onto the diagram as a note ("Add to diagram"), which can be moved anywhere with the Move tool, rubbed out, undone, and is saved, encrypted and synced like any drawing.
12. **Never trade accuracy for tokens or speed.** Saving tokens means reusing icons, templates and scripts, never skipping a check. See "Quality safeguards".
13. **Answered questions first, every control works.** In every round, questions with a full answer come first, starred ones next, then the rest in the chosen sort order (see "The round list"). The status filters include **Answered**, and answered cards carry a clear "✓ Answered" badge. The Sort menu offers only orders that change the list in that round.
14. **Every model writes to the same bar.** Sonnet 5.5 and any lighter or faster model follow ANSWER-GUIDE.md "The strict process for every model" (outline, a primary source for every fact, the round's edge cases, `audit`, the 20 out of 20 score sheet), so their answers match a careful Opus answer; when they can't, they stop and ask for an Opus review instead of pushing.
15. **Ask AI knows what you are studying, and you can ask about one part of a diagram.** Every Ask AI on the bank (a whole diagram, one part of it, text selected in an answer, and Ask AI about it on a question with no answer yet) sends the question, its round, roles and level, the answer section it is in, the heading and lines just before a diagram and the answer's key points, so the AI answers for that interview and that round. On any diagram, existing or future, you can pick one box, arrow, group label or note (finger, S Pen or mouse) and ask about just that part with quick options fitted to the round (Threats in security rounds, Scale it in design rounds). Answers and your own notes are saved as comments on that part: several per part, a small marker with a count, a reading view with a short preview and Read more that works in portrait and landscape on a phone and a tablet, and every comment can be edited and deleted. Comments are stored with the diagram's drawings (encrypted, synced, in backups). It is built into the shared renderer and page code, never per answer. See "Context for Ask AI" and "Pick a part and comments".
16. **Saved AI notes read cleanly and can be trimmed.** An AI note saved under a line of an answer (Add below) takes the full width under that line, in every section (the Try it yourself checklist, the card lists, the numbered steps, the interviewer bubble), and is drawn plain inside: its own lists, quotes and tables never pick up the page's card styles, and ticking a checklist item strikes through only that item's words, never the note. A long note opens as a short preview with Read more and Show less (remembered on this device). Edit on a note (block or comment) lets you take out chosen parts by tapping them (a paragraph, a list item with its sub-items, a table row or the whole table, one code line or the whole block), with Save, Cancel, Edit as text and Undo; taking out every part deletes the note after a question, with Undo. Pen writing beside a note stays beside the same words after an edit. This is the shared highlights code, so it works the same on every locked page (books, notebooks, the question bank), with finger, S Pen, mouse and keyboard, in portrait and landscape, light and dark. See "AI notes on answers".
17. **Pen marks stay on their words.** A mark made with the page Pen (an underline, a circle, an arrow, handwriting) stays beside the words it was written next to when a section is folded or opened (one at a time, or Fold all and Open all), a follow-up opens, an AI note opens above it, the tablet or phone is turned, the text size changes, the page is reloaded or the answer is rewritten around it. While its section is folded the mark is hidden, never left floating over another section's title; a mark on a section's title stays on the title. It must work on a Galaxy Tab S8+ (portrait and landscape), a Galaxy S24 Ultra and a desktop, and drawings saved before this change keep working. See "Pen, Paper and swipe on the whole page" and CLAUDE.md (Pen ink).
18. **Everything stays inside the diagram, readable on every screen.** The owner asked for this on Dec 14, 2026, for the Galaxy Tab S8+ (portrait and landscape), the S24 Ultra phone and a desktop, with a finger, the S Pen and a mouse. In Draw the S Pen writes anywhere on the diagram's canvas, beside and below the drawing too, and the diagram grows to keep it. A note put on a diagram is formatted like the answer (bold, code, headings, numbered and bulleted lists, spacing), in a neutral card with a thin coloured edge that suits light and dark, a sensible width, and folds with Read more when long; it still moves, rubs out, undoes and saves as before. Picking a part, asking about it and reading its comments never leaves full screen: the part's card opens next to the part, inside the diagram (a sheet from the bottom on a phone), and Ask AI docks beside the diagram (on the right in landscape, along the bottom in portrait) without covering it. Each part, and the whole diagram, has one chat: asking about words in an answer or a comment quotes them in that same chat instead of opening a second one, and any answer, or the whole chat, can be saved as a comment on the part or put on the diagram as a note. See "Pick a part and comments" and "Add to diagram".
19. **A note shows the parts it is about.** The owner asked for this on Dec 15, 2026. A note added to a diagram from a part's chat is placed beside that part, opens with that part's name and icon in a small tag of its colour and is joined to the part by a thin dotted line, with nothing to set by hand. In every note, the boxes, arrows and groups it names are small tinted tags: a tap (or a mouse or S Pen held over one) lights that part up on the diagram and brings it into view, and while picking a tap opens that part's card. In Draw or Move the names are plain words, so the pen and dragging work as before. It must work on a Galaxy Tab S8+ (portrait and landscape), a Galaxy S24 Ultra and a desktop, and notes saved before this change keep working (their names are linked too). See "Notes name their parts".
20. **Tap a part to read everything about it.** The owner asked for this on Dec 15, 2026: a part with comments or a chat opens its own card when tapped, without picking first and without leaving the page or full screen, and the card shows that part's comments in full (no Read more to tap through) and its chat, saved per part, with a way to carry on in the chat. It must look well designed and work on a Galaxy Tab S8+ (portrait and landscape), a Galaxy S24 Ultra and a desktop. See "Pick a part and comments".
21. **Notes on a diagram are easy to read.** The owner asked for this on Dec 15, 2026: each note about a part opens with the part's name and icon as a coloured tag and a one-line summary, each point of a list starts with a bold lead word, a long note shows its summary and point names closed and opens in place with Read more, the edge is a thin border in the part's colour, and the text is a little larger with more line spacing. Notes the owner already placed never move (pen marks point at them); new notes about a part sit together beside it, and every note can still be dragged. See "Notes name their parts".
22. **The part card can be made bigger.** The owner asked for this on Dec 15, 2026: the card that opens for a part of a diagram can be resized or shown bigger, because it felt narrow on the Galaxy Tab S8+ in portrait. It must work by finger, S Pen and mouse on the Tab S8+ (portrait and landscape), the S24 Ultra and a desktop, stay inside the screen at every size and when the screen turns, and open again at a sensible size. See "Bigger and resizable card" under "Pick a part and comments".
23. **Dock the part card beside the diagram, and remember it.** The owner asked for this on Dec 15, 2026 ("Add 1 and 3" of four options): the card can be docked as a panel beside the diagram so both stay in view, and it opens again at the size and the docked or floating state last left. Same devices and checks as 22. See "Docked panel" under "Pick a part and comments".

## Start here

**What it is.** A password-protected study page on the owner's public blog (haranloga.github.io, a static site built with blargh and deployed by GitHub Pages). It lists the best interview questions per round, taken from the owner's question banks in their private app **meganotes** (GitHub repo `haranloga/meganotes`). Some questions have a full study answer. Everything readable stays private: the page is encrypted, and the answers and the bank copy live only in the private meganotes repo.

**What you need.** Write access to both repositories through `git` and `gh` (GitHub CLI), and Node.js. You never need the library password: GitHub locks the page (see "Locking on GitHub"). Never ask the owner for the password or a token, and never give them commands to run.

**Which task?** Before any of them, read "The owner's requirements" above. For a question's link or id, the five steps from start to live are in CLAUDE.md and AGENTS.md ("Start here: the owner gives a question's link or id"); the details are in "Writing or changing the answer to one question" below.

| The owner says | Do this |
| --- | --- |
| Pastes a link `.../locked/questions/#q=<id>`, an id like `88926597d5`, or the page's **Copy request** text ("Question bank question <id> (<link>): "<question>". Write its full answer...") | "Writing or changing the answer to one question" |
| "Write answers for the next rounds" or similar | The same, for each question they name or, if none, the round's first unanswered question (see "Which questions get answers first") |
| "Update the interview question bank" | "Monthly update" |
| "Add 10 more questions to every set" (any number, every round or one round) | "Adding more questions to every round" |
| "I was asked this in an interview, add it" (a custom role or a new question) | "Adding a question from a real interview" |
| The page didn't update, or the Lock question bank run failed | "Locking on GitHub" |
| "Make the answers look better", or a change to the answer page or its diagrams | "How an answer page looks and works", "Changing the answer page, step by step" and "Diagrams" |
| "Make it more readable", "the text or diagram labels are too small" | "Changing the answer page, step by step", recipe 2 |
| Drawing on diagrams, the S Pen, tools, colours or the eraser | "How an answer page looks and works" (Drawing on diagrams) and recipe 4 |
| Ask AI on a diagram, Add to diagram, the Move tool | "How an answer page looks and works" (Ask AI on diagrams, Add to diagram) |
| What Ask AI is told about the question; picking one part of a diagram; comments on parts | "How an answer page looks and works" (Context for Ask AI, Pick a part and comments) |
| The Pen, Paper tab or swipe on the bank's pages | "How an answer page looks and works" (Pen, Paper and swipe on the whole page) |
| "Put it live" | "Changing the answer page, step by step", "Putting a change live" |

**Writing an answer?** Read [ANSWER-GUIDE.md](ANSWER-GUIDE.md) as well: what each section must hold, a good and a weak example of each, and a checklist. Any model other than Opus (Sonnet 5.5, Haiku, a faster model) follows its "The strict process for every model" step by step, with the edge-case checklist for the round, `audit`, and the score sheet; every model runs `audit` and the score sheet before a push.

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

## Reuse, don't rebuild

Everything in this table already exists and works. Use it as it is, and add only what is truly missing, so no session spends time or tokens making the same thing again.

| You need | Use | Don't |
| --- | --- | --- |
| A new answer file | Copy `templates/question-bank-answer.md` (every section, a ready diagram, the right formats) | Write the structure from scratch |
| Icon and logo names | `node scripts/qb-preview.cjs --list` (three short lines), or the tables in "Diagrams" | Open `scripts/qb-icons.cjs` or draw icons |
| A system diagram | The template's diagram: change the names and labels, move nodes, add or drop a few | Design a layout from nothing |
| A product logo | `logo=kafka`, `logo=redis`, `logo=flink` | Paste SVG into an answer |
| A cloud service icon | The generic icon from the table in "Diagrams" (S3 is `storage`, SQS is `queue`) | Draw the provider's icon |
| To look at diagrams | `node scripts/qb-preview.cjs <answer.md>` then `cairosvg` for a PNG | Write a render script |
| To test the page without a browser | `scripts/qb-smoke.cjs` (recipe 1) | Write a new jsdom test |
| To see the whole page | `node scripts/question-bank.cjs preview <id> --site html` | Build your own HTML |
| To check an answer | `node scripts/question-bank.cjs answers --from <folder>` | Read the renderer to guess the rules |
| Colours, icons and interaction on the page | Already done for every answer by `src/qbank.js` and `src/_css/qbank.css` | Add styles or HTML inside an answer |
| Pictures in an answer | ```` ```diagram ```` blocks (text, drawn at build time) | Image files |

**What to read for each task.** Writing or improving one answer: ANSWER-GUIDE.md, the template, the `--list` output and `find` output. That is all. Open `src/qbank.js`, `src/_css/qbank.css`, `scripts/qb-diagram.cjs` or `scripts/qb-icons.cjs` only to change the page or the icon library, and then `grep -n` for the part you need instead of reading the whole file (they are 14 to 85 KB).

**Adding to the shared parts.** When something really is missing (an icon for a new kind of thing, a section kind, a logo), add it once to the shared file as "Diagrams" and "How an answer page looks and works" describe, and add its name to the tables here, so every later answer reuses it.

## Quality safeguards

Some rules here save time and tokens. None of them may cost accuracy. These are the ways a session could lower quality while following the letter of this guide, and what to do instead. They hold for every model, large or small.

| Risk | What to do |
| --- | --- |
| "Reuse, don't rebuild" read as reusing facts | Reuse covers icons, logos, the template, scripts and page code only. Facts, numbers and limits are checked again for every answer, even when another answer already states them. Never copy a section from one answer into another. |
| The template's diagram kept because it is quicker | The diagram must show this answer's design. Start from the template's layout, but every box, arrow and label comes from the answer; drop what the design does not have. |
| "That is all" to read, read as "no sources" | The short reading list is about this repository's files. Checking facts against official docs, RFCs and papers (ANSWER-GUIDE.md "Accuracy and coverage review") is always part of the work. |
| A source can't be fetched (paywall, blocked, offline) | Try another reliable source. If no source can be read, don't fill the gap from memory: drop the claim or write it as an estimate with its arithmetic, and list it in the report as unchecked. |
| A smaller or faster model (Sonnet 5.5, Haiku or another), or a session short on context | Same checks, same bar. Follow ANSWER-GUIDE.md "The strict process for every model" step by step: outline first, a primary source for every fact, the round's edge-case checklist, `audit` with no FAIL, and the score sheet at 20 out of 20. Finish fewer answers fully rather than more answers partly. When a step can't be done, stop and tell the owner the answer needs an Opus review ("When to stop and ask for an Opus review"); don't push it. |
| Several answers in one request | Each gets its own fact check, coverage review, diagram look and preview. Report per answer. A batch is never a reason to shorten one. |
| `--more` or the monthly update used to fill a count | Every new question meets the quality bar in "Monthly update". A round may stay short; a dropped question is not replaced. |
| `same` (no repeats) loses the better wording | In `same A B`, B is the one shown: make B the clearer, more complete wording, or the one that has an answer. If A asks something B doesn't, they are not the same question: keep both. |
| An error found in an answer you weren't asked to change | Don't rewrite it (it is in `answers.json`), but tell the owner which answer, what is wrong and the source, so they can ask for the fix. |
| Publishing before review | An answer goes to meganotes' answers branch only after `answers --from`, the diagram render, the page preview and `qb-smoke.cjs` pass and the accuracy review is done, because the lock workflow publishes whatever is there. A failed check stops the push. |
| Ask AI notes taken as answer text | A note made with Ask AI (on a page or a diagram) is the reader's own, saved in their encrypted notes. AI output never goes into an answer file without the same fact check as any other text. |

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

**Role picks.** The top 100 of a round is mostly asked of the biggest roles. So that picking a smaller role still gives a full list, each role also gets its own best 30 questions in each round (`PER_ROLE`). Those extra questions are added with reason `role`: the page shows them when that role is picked, or under All roles when they have a full answer or (with the Practised, Nailed or Starred filter) one of your marks, and they never count toward the 100. If one later ranks inside the round's top 100, it becomes an ordinary top-list question.

## How questions are ranked

Score (higher first), in `analyse`:

- how many companies asked it (log scale), plus a bonus by kind: reported by candidates or LeetCode 3, interview guide 2, practice question 1;
- how recently it was asked, how often (`freq`), and whether it is marked must-know;
- a bonus when the wording fits the round (`TOPIC`), and for knowledge rounds a small bonus for explain/what/why questions and a penalty for build tasks filed there (`CONCEPT_ROUNDS`).

In the AI engineer section, and in the ML System Design and AI / LLM rounds, AI questions come first. Behavioural-sounding questions in technical rounds are moved to Behavioral (`BEHAV_RE`).

## The round list

`drawRound` in `src/qbank.js` draws one round: role chips, status filters, Sort, search and the cards.

- **Order:** a question with a full answer first, then starred ones, then the Sort choice (`SORT_BY`: Best first, To do first, Most companies, Asked most recently, Hardest first). Starring a card does not move it until the list is drawn again, so it does not jump under your finger.
- **Sort menu:** an order that would not change this round (for example no question has a date or a difficulty, as in most security rounds) is left out, so every choice does something. Best first and To do first are always there. A saved choice the round lacks shows Best first and is kept for the next round (`qb-prefs`).
- **Status filters:** All, To do, Practised, Nailed, Starred and Answered. Starred and Answered show how many there are for the role on screen. Under All roles, every role pick with a full answer is listed too (at the top, with the other answered questions), and Practised, Nailed and Starred look at all of the round's role picks (`MARKS`), so a role pick you marked or one with a full answer still shows there; the count line then says, for example, "of 142 (the top 100 and 42 role picks)". Previous and Next answer on an answer page include role picks too.
- **Numbers:** `#n` is the rank in the round's top list, or in the role's list when a role is picked, so it stays the same when answered or starred questions move up.
- **Answered cards:** a "✓ Answered" badge right after the number, a green edge (practised and nailed colours win), and a Read answer button.

Test without a browser by giving the jsdom harness the whole bank (the preview page holds only one question): the recipes in "Changing the answer page, step by step" with a page built from `pageData`, then switch every Sort option, status filter and role chip and check the order.

## Practising coding questions

Every coding question (the Coding round, or any question with a LeetCode link) has a **Practise** button.

- **One of the NeetCode book's problems** opens that book's page, so the code, approach notes, AI chats and re-solve schedule stay in one place. `build` finds them from the folder names under `src/locked/neetcode*/` (`004-two-sum` is LeetCode's `two-sum`): by the question's LeetCode link in any round, or by its title in the Coding round only (a title like "Design Twitter" is also a system design question). The page path goes in the question's `nc` field, inside the encrypted page. Marks are shared both ways: Practised or Nailed here records With hints or Solved in the book (`nc:<book>`), and a re-solve recorded on the book's page shows here. Whichever was marked last wins. Taking a mark off here leaves the book's history alone.
- **Any other coding question** opens a practice view on the same page (`#c=<section>/<id>`), built by `src/qbank.js` around the NeetCode tools in `components.js`: `window.__nc.chapter(main, "questions", {slug: <progress id>, title}, {practice: true, link})` gives the Code editor, Hint and My approach bar, and the same editor, AI help and notes. Saved code, chats and notes use the book name `questions` (`ncode:questions:<id>`, `ncchat:questions:<id>`, `ncnote:questions`), keyed by the progress id, so the same question in both sections shares them. Its marks are the question bank's own.

The question text for the practice view is the question's own title and facts from the encrypted page (with its round), plus, when the question has a full answer, the words of its "How the interviewer asks it" section and a link to the answer. Nothing about a question is committed outside it.

**Giving the AI help the full problem.** A bank question is often only a name ("Move Zeroes"), which is too little for the editor's AI help and the Hint button. So:

- The practice view has **Add the full problem** (`.nc-pd`, filled in by `__nc.chapter` from `opt.details`): paste the statement, examples and constraints. It is saved as field `p` of `ncnote:questions[<id>]` (encrypted, synced, listed by Search my notes as "Problem"), shown in the Question section, and so read by `ceProblem` for every AI request and by the Hint button.
- Until a problem is pasted, while the problem text is under 500 characters (`CE_SHORT`), every request adds `ceShort`: it names the LeetCode problem when the link gives one, tells the AI to work from its usual full version, and (except line hints and follow-ups) to start by saying which input and output it assumes, or to ask for the problem if it doesn't know it. `cePasted` turns the note off once a problem is pasted.
- Test without a browser: the jsdom recipe in "Changing the answer page, step by step" works for the practice view when the harness stubs `HTMLCanvasElement.prototype.getContext` and makes script loads fail (`Node.prototype.appendChild` firing `onerror`), both before the page's scripts run, so the editor falls back to Write mode instead of waiting for CodeMirror.

## Full answers

A question can have a full answer: tap it (Read answer, or the title) and it opens as a study page at `#q=<id>` (older links `#a=<id>` and `#a=<section>/<id>` still work). The page has the interviewer's own wording first, then a "try it yourself" task that hides the rest until the reader is ready, how to approach it, the answer with diagrams where they help, the spoken answer, follow-ups to answer before revealing, related questions, points that score extra, mistakes to avoid, key takeaways and a self-check quiz. Each part is a coloured section that folds, with a sticky row of chips to jump between them, Test yourself (folds everything but the question), Ask AI and notes on any sentence (kept per answer under `/locked/questions/a/<id>/`), and the same Practised, Nailed and Star marks as the list. "How an answer page looks and works" has the details.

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

1. `node scripts/question-bank.cjs find <id>` (or the whole link) gives the round and full wording; `find "<words from the question>"` gives the id when only the words are known. In a fresh clone, run `node scripts/question-bank.cjs fetch` first.
2. Read `question-bank/answers.json`. **An id already listed there has an answer: change it only when the owner asks for that question by id or link.** Never rewrite an answer as part of another task or a monthly update.
3. Write or edit `question-bank-answers/<id>.md` in meganotes (on the branch the session may push to), following ANSWER-GUIDE.md "The strict process for every model" step by step (required for Sonnet 5.5 and any lighter or faster model). `node scripts/question-bank.cjs answers --from <that folder>` checks every file and records it in `answers.json`; `node scripts/question-bank.cjs audit <id> --from <that folder>` must show no FAIL, and the score sheet ("Score before you push") must be 20 out of 20.
4. Push meganotes, then commit `question-bank/answers.json` here and push it to `main`. That push starts the "Lock question bank" workflow, which fetches the answers and locks them in (see "Locking on GitHub"). Give the owner no commands to run.

After the push, check the Lock question bank run (`gh api "repos/haranloga/haranloga.github.io/actions/workflows/lock-question-bank.yml/runs?per_page=1"`). Its log says how many full answers the page holds. Then tell the owner the answer is live (a reload shows it).

### Which questions get answers first

The owner asked for one answer per round first, in round order, starting with each round's top question, then the code editor's AI help, then more answers. `question-bank/answers.json` shows which rounds have one (its second field is the round). For a round with none, take its first question on the page (the ledger's `added` entries of that round, ranked as the page ranks them; `review` lists them in order). If the top question repeats one that already has an answer in another round (for example ML System Design's top question is the same fraud system as System Design's), take the next one and say why.

### What a great answer looks like

**[ANSWER-GUIDE.md](ANSWER-GUIDE.md) is the full guide**: the standard, what each section must hold, good and weak examples, which sections each round needs, and the checks before pushing. In short, the owner studies from these, so each one is a complete lesson, not a summary:

- **How the interviewer asks it**: the scenario exactly as an interviewer would say it in the room, with numbers, constraints and context, in a quote. Then two or three other phrasings, then "What they are really checking".
- **Try it yourself**: four to six `- [ ]` tasks to sketch in ten minutes before reading on, and one `[!tip]` nudge.
- **How to approach it**: a timed plan (a table of minutes, step, what you say) and one `[!tip]` with the opening line that impresses.
- **The answer**: numbered subsections, tables for comparisons, real commands, code or config where they make it concrete, `[!note]` and `[!warn]` callouts. Accurate and current: name real tools, standards and limits, and don't invent numbers.
- **Diagrams** for System Design, Security Design, Threat Modeling, ML System Design, Incident Response, Troubleshooting, Decomposition and LLD, and anywhere a picture beats words. Put each where it helps (one for the whole system, more for the hard parts), not all at the end. Check that labels don't overlap: render it (see "Diagrams") and look at it.
- **The spoken answer**: what to say out loud in two to three minutes, in the first person.
- **Follow-up questions**: five or six that interviewers really ask next, each with a short, exact answer.
- **Related questions**: copied word for word from the bank (`find "<words>"` shows the exact text), so the page links them.
- **Cross-cutting points that score extra** and **Mistakes to avoid saying**: short bullets.
- **Key takeaways**: four or five numbered items, each a bold phrase and one sentence.
- **Self-check**: three to five multiple-choice questions that test applying the idea, each with exactly one right option and a `Why:` line.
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
## Try it yourself
- [ ] Something to sketch before reading on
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
## Key takeaways
1. **The idea.** One sentence.
## Self-check
### A scenario and a question?
- [ ] A tempting wrong option
- [x] The right option
- [ ] Another wrong option
Why: Why the right one is right and the others are not.
```

Only "How the interviewer asks it" and "The answer" are required; leave out a section that does not fit the round (a coding question has no spoken answer, an HR question no diagram). Rules the check enforces: the id matches the file name and is a known question, nothing comes before the first `##`, no section twice, every follow-up has an answer, every self-check question has at least two options, exactly one `[x]` and a `Why:` line, no `<script>` or other active HTML.

- **How the interviewer asks it**: the full question as said in the room, in a quote, with the numbers and constraints they give, then other phrasings and what they are checking. Never only a title like "Two Sum".
- **Labelled lists**: a line `Other ways you'll hear it:` (or `What they are really checking:`) followed by a list is drawn as phrasing chips (or a list with ticks). Any other `Label:` line before a list becomes a small heading.
- **Numbers**: `### 1. Title` in The answer and How to approach it gets a number badge.
- **Callouts**: a quote starting `[!tip]`, `[!note]`, `[!warn]`, `[!key]` or `[!say]` becomes a coloured box.
- **Code**: fenced blocks with a language, as in posts. They get colours and a Copy button.
- **Related questions**: written as they appear in the bank, so the page can link each one to its answer or round.
- Write in plain English, no em-dashes. Flashcard-style questions inside an answer follow the "always advanced" rule in CLAUDE.md.

### Diagrams

A fenced block with the language `diagram` is drawn at build time as an SVG that follows light and dark mode and opens full screen with pinch zoom, drag and the + and − buttons. Put each one in the section where it helps, not all at the end. ANSWER-GUIDE.md, "Diagrams in an answer", says how to make a good one; this part is the reference.

There are two styles:

- **Icons** (`style icons`, best for architecture): each node is a large illustrated icon (users, a globe, server racks, a database cylinder, a red cache, an orange queue, a green bucket, gears...) with its label under it, as in a polished system design poster. A node can also be a real product's logo.
- **Boxes** (the default, best for flows and decision steps): each node is a rounded box with a small line icon and its label inside.

```text
style icons                                 (leave out for boxes)
title The whole system: what this diagram shows
grid 255 135                                (column width and row height, px)
node pay 1,1 "Payment API" icon=servers sub="authorization"
node bus 2,1 "Event stream" logo=kafka sub="topics"
node fs 1,2 "Feature store" logo=redis
group purple "Decision path" pay fs label=bottom
edge pay ~> bus "events"
edge pay <-> fs "features" color=red
note 0,3 "A short note"
```

- `node id col,row "Label"` with optional `sub=` (a second, smaller line), `icon=`, `color=` and `w=` (the box width, or in icons style the width labels wrap at, in px). Columns and rows may be decimals.
- In icons style every node needs `icon=` or `logo=`, and a node's colour defaults to its icon's own colour; `color=` recolours it. In boxes style a node without `color=` is gray, and only the line icons can be used.
- `logo=<name>` (icons style only) draws a product logo on a white tile. Use it only when the answer names that product.
- `group <color> "Label" <node> <node> ...` draws a dashed, tinted box around those nodes. `label=right` or `label=bottom` moves its name when an edge label would cover it, `pad=` changes the space around the nodes.
- Edges: `->`, `<->`, `~>` (dashed, async) and `<~>`, with an optional `"label"`. `via=h` or `via=v` picks the first leg, `ao`/`bo` shift where it leaves or meets a node (px), `bend` moves the elbow, `color=` colours the line and arrow.
- Colours: blue, green, orange, purple, red, teal, gray, pink, amber, indigo.

**The icons.** `node scripts/qb-preview.cjs --gallery` draws every icon and logo on one sheet (`private/question-bank/preview/gallery-1.svg`); look at it before choosing. Names, by what they show:

| Kind | Icons |
| --- | --- |
| People | `users` (a group), `user`, `analyst` (person with a magnifier), `attacker` (masked) |
| Network and edge | `globe` (alias `dns`), `cdn`, `lb` (alias `loadbalancer`), `gateway`, `firewall`, `network`, `cloud`, `api` |
| Compute | `server` (two racks), `servers` (four racks), `worker` (gears), `container`, `function`, `app`, `phone`, `code`, `terminal`, `agent` (an AI agent), `tool` |
| Data | `db` (cylinder), `cache` (red stack, like Redis), `queue` (orange), `stream`, `storage` (green bucket), `doc`, `log`, `layers`, `vector`, `graph` |
| ML | `model`, `lab` (training), `chart` |
| Security | `lock`, `key`, `shield`, `eye`, `bug`, `rules` |
| Operations | `alert`, `dashboard`, `clock`, `flag`, `search`, `mail`, `card`, `bank`, `check`, `x` |

The illustrated icons live in `scripts/qb-icons.cjs`; `graph`, `vector`, `function` and `tool` exist only as line icons (in `scripts/qb-diagram.cjs`) and are drawn on a coloured tile in icons style.

**Logos.** `kafka`, `redis` and `flink`, from [Simple Icons](https://simpleicons.org) (CC0; some marks are under the owner's own licence, noted per logo in `scripts/qb-logos.json`). Logos are trademarks: use them only to name the product an answer really uses, never changed or recoloured, and never to suggest the owner is endorsed.

**Adding an icon.** Add an entry to `ICONS` in `scripts/qb-icons.cjs`: `name: ["<default colour>", '<svg markup>']`, drawn on a 64 by 64 grid. Use the shape classes so it follows the node's colour and the theme: `qa` the colour, `qb` a darker shade, `qc` white, `qn` ink, `qk` an outline in the colour, `qg` a green light, `qv` details on ink, `qw` a white line. Run the gallery, check it in light and dark, and add it to the table above.

**Adding a logo.** Install the `simple-icons` npm package in a scratch folder outside the repository, then `node scripts/qb-logos.cjs <that folder>/node_modules/simple-icons kafka=siApachekafka redis=siRedis flink=siApacheflink <name>=<siExport>` rewrites `scripts/qb-logos.json` with the old and new logos (list every logo you want to keep). Check the brand's own guidelines link in the file first.

**A cloud service that is not in the list** (a new AWS, Azure or Google Cloud product, or any other). Decide in this order, and stop at the first that works:

1. **A generic icon, with the product's name as the label.** Almost every cloud service is one kind of thing the icons already show. Write `node q 2,1 "SQS" icon=queue sub="order events"`, not a new icon.

   | The service is | Use | For example |
   | --- | --- | --- |
   | Functions, serverless | `function` | Lambda, Azure Functions, Cloud Run functions |
   | Object storage | `storage` | S3, Blob Storage, Cloud Storage |
   | Queue | `queue` | SQS, Service Bus, Cloud Tasks |
   | Event stream, pub/sub | `stream` | Kinesis, Event Hubs, Pub/Sub |
   | Database | `db` | DynamoDB, RDS, Cosmos DB, Spanner, Firestore |
   | Cache | `cache` | ElastiCache, Azure Cache for Redis, Memorystore |
   | CDN, edge | `cdn` | CloudFront, Front Door, Cloud CDN |
   | API gateway | `gateway` | API Gateway, API Management, Apigee |
   | Load balancer | `lb` | ALB, NLB, Azure Load Balancer, Cloud Load Balancing |
   | Containers, Kubernetes | `container` | EKS, ECS, AKS, GKE |
   | Virtual machines | `server` or `servers` | EC2, Azure VMs, Compute Engine |
   | ML training or serving | `model`, `lab` | SageMaker, Azure ML, Vertex AI |
   | LLM or agent service | `agent` | Bedrock, Azure OpenAI, Vertex AI agents |
   | Keys, secrets, identity | `key`, `lock` | KMS, Key Vault, Secret Manager, IAM, Entra ID |
   | Firewall, WAF | `firewall`, `shield` | AWS WAF, Azure Firewall, Cloud Armor |
   | Monitoring, logs | `dashboard`, `log`, `alert` | CloudWatch, Azure Monitor, Cloud Logging |
   | Data warehouse | `layers` or `db` | Redshift, Synapse, BigQuery |
   | DNS | `dns` | Route 53, Azure DNS, Cloud DNS |

2. **A new generic icon**, when the service is a kind of thing no icon shows yet (for example a quantum computer, or a satellite link). Draw it in `scripts/qb-icons.cjs` in the same style ("Adding an icon"), name it after the kind of thing, not the product, and add it to the tables above.
3. **The provider's own official icon**, only when the answer is about that cloud and the reader should recognise its icons (a Cloud round, or an "on AWS" design). Take the SVG unchanged from the provider's official architecture icon pack: AWS Architecture Icons ("We allow customers and partners to use these toolkits and assets to create architecture diagrams"), Azure architecture icons (allowed in diagrams, training and documentation, but not cropped, flipped, rotated or distorted, and not for your own product) or Google Cloud's official icons (offered for architecture diagrams). Record each one in the logos file with its source link and the provider's terms, and draw it as a logo (`logo=`), never recoloured. The diagram renderer takes Simple Icons paths today, so the first official icon also needs `scripts/qb-diagram.cjs` to draw a whole SVG as given (keep its colours; strip any script or link). None are in the repository yet.

Never draw a provider's icon ourselves or alter one to fit: either use a generic icon or the official one as it is.

A mistake in a diagram stops `answers` and `build` with the file and line, and an unknown icon or logo lists the known names. To look at the diagrams before pushing, run `node scripts/qb-preview.cjs <answer.md>`: it writes one SVG per diagram and an HTML page showing them to `private/question-bank/preview/` (git-ignored). Turn an SVG into a PNG with `cairosvg` (`pip install cairosvg`) to look at it without a browser. Text sizes are the constants `FL`, `FS`, `FE` and `FG` in `scripts/qb-diagram.cjs` (15, 12.5, 12.5 and 12 px, chosen to read on a phone) and must match `.qd-l`, `.qd-s`, `.qd-et`/`.qd-note` and `.qd-gl` in `src/_css/qbank.css`, because box sizes are worked out from them. Fix overlapping labels and crossing lines by moving nodes (decimal rows and columns help), shortening `sub=` text, moving a group's label, or dropping an edge in favour of a `note`.

## How an answer page looks and works

The page is drawn in the browser by `src/qbank.js` (`drawAnswer`) from the HTML that `scripts/qb-answers.cjs` makes of each answer file, and styled by `src/_css/qbank.css`. Everything follows light and dark mode and keeps the site's look (Inter, the site's colours, radii and spacing tokens).

**Each section has its own colour, icon and subtitle**, as a tinted band at the top of a folding card, with a matching dot on its chip in the sticky row:

| Section | Colour | Drawn as |
| --- | --- | --- |
| How the interviewer asks it | blue | A chat bubble from the interviewer; other phrasings as chips; what they check with ticks |
| Try it yourself | pink | Tickable task cards, a 10-minute timer and Show the answer |
| How to approach it | violet | The timed plan table and numbered steps |
| The answer | indigo | Numbered subsections with badges, tables, code with Copy, callouts, diagrams |
| The spoken answer | teal | A speech bubble from "You" |
| Follow-up questions | amber | Numbered cards that open on tap, Got it / Not yet on each, and a progress bar |
| Related questions | gray | Links to each question's own page |
| Cross-cutting points that score extra | green | Cards with a tick |
| Mistakes to avoid saying | red | Cards with a cross |
| Key takeaways | gold | Numbered cards |
| Self-check | cyan | Tappable options, right or wrong shown with the reason, a score and Try again |

**Try it first.** The first time a reader opens an answer that has a Try it yourself section, every section after it is locked (folded, marked "Locked: try it first") until they tap **Show the answer**. The optional 10-minute timer only says when time is up. Chips and Open all skip locked parts and point back to the task. Once shown, the question's id is kept in `localStorage` `qb-seen` (this device only, the newest 500, not synced on purpose), so the next visit opens unlocked with the task folded. **Test yourself** locks it again.

**Follow-up marks** (Got it, Not yet) and self-check picks last for the visit only; the lasting marks are the page's Practised, Nailed and Star.

**Drawing on diagrams.** Every diagram has a Draw button. The S Pen or a mouse draws, a finger scrolls, and the pen's side button or eraser end rubs out with any tool. The tools bar has three rows: the tools (Pen, Highlight, Line, Arrow, Box, Circle, Text, Eraser; on a phone only their icons show), then six colours and Thin, Medium and Thick (or, with the Eraser picked, "Just the part I touch" or "Whole strokes"), then Undo, Redo, Clear all and a note that says whether the drawing is saved ("✓ Saved", "Saving…", "Not saved: try again", or "Not kept in a preview" when the notes store is missing). Ctrl+Z and Ctrl+Shift+Z (or Ctrl+Y) undo and redo. The part eraser cuts a stroke where it touches and keeps the rest as new strokes; a shape rubbed in part becomes pen strokes; text always goes whole. One rubbing drag, or Clear all, is one Undo. The last tool, colour, size and eraser kind are remembered on this device (`qd-ink` in localStorage). In Full screen the S Pen always draws with the chosen tool and a finger moves and pinches. Strokes are kept in the diagram's own coordinates, so they stay on the same boxes at any size and zoom. They are saved per answer and diagram as `ink:/locked/questions/a/<id>/d<n>/` (`{v, s: [{id, t, c, w, p, k?, tx?}]}`; `k` is the tool, none for the pen, else `hl`, `line`, `arrow`, `rect`, `ellipse` or `text`; a shape keeps its two points in `p`, text its one point and its words in `tx`; n counts the answer's diagrams from 0), encrypted like other ink, so backup, sync and password changes carry them; a rubbed-out stroke stays as `{id, t, del: 1}` so sync never brings it back. Up to 3000 strokes per diagram are kept. Code: `diagramInk` (with `commit`, which adds and removes strokes in one saved step, and the undo and redo stacks of `{a, r}` entries), `inkTools`, `inkFigure` and the pen part of `openDiagram` in `src/qbank.js`, storage `window.__qdInk` and `qdClean` in `components.js`. Adding or removing a diagram above another in an answer moves its drawings to the next one, so add new diagrams after the existing ones where you can.

**Ask AI on diagrams.** Every diagram's caption has an Ask AI button (before Draw). `scripts/qb-diagram.cjs` `render` returns `desc`, a plain text description of the diagram ("Diagram: <title>", then "Boxes:" with each label, sub line and group, "Arrows:" with `A -> B: label` and `(dashed)` or `<->`, then "Notes on the diagram:"; at most 3000 characters), and `figure` writes it on the figure as `data-qd-desc`. The button (`diagramAsk(fig, hl)` in `src/qbank.js`, called by `drawAnswer` for each figure) registers the diagram with the highlights API's `hl.diagram(fig, {title, desc, add})` in `components.js` and opens the normal Ask AI card for it, with diagram chips (`DG_TASKS`: Walk me through, Why this design, Labels, Quiz me, plus Threats or Scale it from `DG_LENS` by the round, see below), the same Groq then Gemini chain, the same cooldowns and fallbacks, and its own saved chat (`aichat:` under the answer's path, asked text "Diagram: <title>", with " (2)" and so on for two diagrams of the same title). The prompt sends the description and the question's context (below) and says to keep to what the diagram shows. Selecting text inside a diagram and tapping Ask AI does the same with the description in front of the selection. About 1,000 tokens a question, so a free Groq key (200,000 tokens a day for gpt-oss) covers about 200 diagram questions a day; when Groq runs out, Gemini answers.

**Add to diagram.** In a diagram's Ask AI card the save row shows "Add to diagram" in place of Add below and Add as comment. The picked parts (or the whole answer) become a note on the diagram (`k: "text"` with `bw`, the box width in diagram units; `tx` keeps the answer's Markdown, up to `NOTE_MAX` = 3000 characters, a longer answer is cut at a word and ends with " ..."). The note is drawn as a card (`g.qd-ink-n`: a neutral fill, a thin border and a bar on the left in the chosen colour, `noteLayout` in `src/qbank.js`) with the Markdown laid out the way Ask AI shows it: headings, **bold**, `code`, quotes, numbered and bulleted lists with hanging indents, and a gap between paragraphs, at a readable size. A note longer than `NOTE_FOLD` (9) lines folds with a **Read more ▾ N more lines** row (`g.qd-ink-more`, a button; Show less folds it again); which notes are open lasts for the visit. Its `data-qp` names it ("My note on the diagram: ..."), so Pick a part can ask about it or comment on it. `ink.addNote(tx, c)` in `diagramInk` puts it where it covers the least of the diagram (`getBBox` of boxes, labels, groups and earlier ink, groups count less), widening a long note (up to 520 units) before it grows taller, and under the diagram when nowhere is free; the diagram then grows to hold it (`fitBox`, at most `INK_GROW` = 1600 units past any side, and back to its own size when the note goes). It is one Undo step, and the pen turns on with the Move tool picked. **Move** (the hand tool, `mode "move"`) drags any note, label or drawing; a finger can drag too when Move is on and it touches something, otherwise it scrolls. A move stops `INK_GROW` past any side (`clampMove`), and is one Undo step. Notes are saved, synced and backed up like other ink; `qdClean` keeps `bw` (40 to 4000) and allows the longer `tx` (3000) only when `bw` is there. An older copy of the site on another device, opened before this change, cuts a note to 200 characters (or 1600 before Dec 14, 2026) if it saves over it, so update every device.

**Room to write around the diagram.** While Draw is on, the diagram gets empty room on every side (`svg.__qdRoom`, 30 percent of its height, 140 to 420 units, set by `setOn` in `inkFigure`), so the S Pen and a mouse can write beside, above and below the drawing, on the page and in Full screen. A stroke past the edge makes the diagram grow to keep it (`fitBox`, up to `INK_GROW` past any side; in Full screen the view stays still while it grows, through the `qd-resize` event). Turning Draw off takes the empty room away again and keeps only what holds ink.

**Context for Ask AI.** The page passes `context(el)` to `__highlights` (`answerCtx(q, A, el)` in `src/qbank.js`, read by `ctxOf` in `components.js`), and every Ask AI prompt on the bank starts with it in a `"""` block, then asks for an answer in the setting of that interview question and round, using the terms of their answer. It holds the question as the answer file words it (and as the bank lists it when that differs), the round (and "AI engineer questions"), up to six roles, the level, the answer section the selection or diagram is in, for a diagram the heading it sits under (leading numbers dropped) and up to two blocks of text just before it, and the answer's key takeaways (or the start of The answer when there are none); for a question with no answer yet, the companies that ask it and that no written answer exists. At most 2600 characters, about 650 tokens. It is read from the unlocked page in the browser at the moment of asking, so no question or answer text is ever written into the repository. A text selection passes where it starts (`at`) so its section is found. The round also picks the lens (`lensOf`: threat for threat modelling, security, AppSec, incident and pentest rounds; design for system design, architecture, cloud, Kubernetes, DevOps, infrastructure, ML system and data rounds), which adds the Threats or Scale it chip. Before this, a diagram prompt said only `They are reading "<question>".`

**Notes name their parts.** A note added from a part's chat keeps that part's `data-qp` line in `pt` (`ink.addNote(tx, c, pt)`; `hl.diagram(...).add` passes `partOfQ` of the chat, `qdClean` keeps `pt` on a note with `bw`, at most 300 characters; the whole-diagram chat gives none). `addNote` then places it as close to the part as it can without covering other words (`partBox`; covering costs six times as much as distance), just outside the diagram when the part is at an edge. A second note on the same part joins the first: it takes the same width and goes below, right or left of a sibling where that space is free. Notes already placed never move. `noteLayout` opens such a note with a tag (`.qd-ink-tag`: the part's icon cloned by `miniIcon`, its name from `refName` (an arrow as "A → B", a box or group without its `[in ...]` or `(holds ...)`), in a pill of the part's colour class `qd-c-<color>`, sized by `notePolish` once laid out; a tap lights the part up), and `noteLinks` draws a dotted line in the part's colour with a dot from the note to its part (`g.qd-ink-link`, first in the ink layer, left out when the note touches the part). Every note: the first block is a summary (`qd-ink-sum`, a heading, the first sentence or a short paragraph, a little larger and semibold); list items and paragraphs that start with a lead term ("**Owner:** ..." or "Invocation, when ...", `leadOf`) show it bold (`qd-ink-lead`); a long note shows up to 3 summary lines and the first 3 lead terms when closed, with "Read more ▾ · N more points", and opens in place, drawn on top of its neighbours. The card has a thin border in the part's colour (`--ec`), 12 px corners, text at 0.86 of the pen's size with 1.55 line spacing. In every note the first mention of each part's name is a small tag tinted in that part's colour (`rect.qd-ink-pill` behind the tspan) (`noteRefs`, cached per diagram: arrows as "A -> B", "A → B" or "A to B", box names from their label lines, group names; names under 3 letters skipped and short capitals matched by case; `refRuns` marks them on word edges and never in code). Each is a `tspan.qd-ink-ref` with `data-ref` (the part's line). Browsers do not always hit-test a tspan, so `refAt` finds it by its box (a finger gets 6 px more). A tap lights every element of that part with `.qd-hot` for 2.4 s (`hotPart`: a glow that pulses twice, none with reduced motion), and pans the full-screen view, or scrolls the page, to it when it is off screen; while picking it opens that part's card instead. A mouse or the S Pen over a name lights the part while it stays there (`refHover`, `svg.qd-refhov`). In Draw (and Move) the names are not active. The links are worked out when the note is drawn, so older notes get them too and nothing new is saved.

**Pick a part and comments.** `scripts/qb-diagram.cjs` puts `data-qp` on every part it draws: boxes (`Box: <label> (<sub>) [in <group>]`), arrows (`Arrow: A -> B: label`, `<->`, `(dashed)`), labelled groups (`Group: <label> (holds ...)`) and notes (wrapped in `g.qd-nt`, `Note: ...`), at most 300 characters each; a note you put on the diagram is a part too ("My note on the diagram: ..."). The drawing itself does not change. The caption's **Pick a part** button (`diagramAsk` in `src/qbank.js`, `aria-pressed`, then Done picking) turns on picking: a tap or click on a part (`partAt`: the part under the pointer, else the nearest within 26 px, groups last) outlines it (`.qd-picked`) and opens its card (`partSheet`, `section.qd-ps.qd-pop`) instead of Full screen. Full screen has its own **Pick** button, its own **Ask AI** (the whole diagram) and a **💬 N** button with every comment; picking there opens the same card over the full-screen view, which stays open.

The card is a popover anchored to the part, with a small tip pointing at it: it opens to the right of the part, else left, below or above, else in a corner, always inside the screen, and on screens under 600 px wide it is a sheet from the bottom that sits above the keyboard (`--qd-kb`) while the diagram scrolls or pans (`reveal`) so the part stays in sight above it. It follows the part when the page scrolls, the full-screen view pans or zooms, the window resizes or the screen turns, and it can be dragged by its header. It shows the part's kind and name and two tabs, **Comments N** and **Chat N** (`.qd-ps__tab`; it opens on Comments when there are any, else on Chat). Comments come newest first and in full (no Read more): each with its colour on the left edge, its Markdown drawn as Ask AI draws it, the source and date, Copy, **Ask more** (opens the part's chat with the comment quoted), Edit and Delete (asks first). **+ Write a comment** opens a box with five colours. The Chat tab has the quick asks (`DGP_TASKS` Explain this, Why it's here, If it fails, Quiz me, plus Threats, Scale it or Say it from `DGP_LENS`) and the part's saved conversation (`hl.diagram(...).chat(line)`, read fresh when the chat changes through the window event `qd-chat`): questions on the right with their quote, answers drawn as Markdown, each with **Save as comment** (Saved ✓ once it is a comment), Copy and **Ask about this**; it scrolls to the newest question. **Continue in chat** (or Ask in chat) at the foot opens Ask AI on that chat. A part with comments or a chat (`qd-has`, counted by `chatCounts()`; a part with only a chat gets an outlined marker, `.qd-cmk--chat`) opens its card on a plain tap, without Pick a part, inline and in Full screen (`cardAt`; in Full screen a single tap waits 280 ms so a double tap still zooms, and the click that follows the opening tap is swallowed so it never lands on the card). Esc, ×, or a tap outside it (not while writing or editing) closes it; in Full screen Esc closes the card first, then the view. `fig.__openPart("")` and the 💬 button open the whole diagram's comments grouped by part; comments on the whole diagram use the part name `Whole diagram` and get a marker at the diagram's top right (`.qd-cmk--all`).

**Bigger and resizable card.** The owner asked for this on Dec 15, 2026, because the card felt narrow on the Galaxy Tab S8+ in portrait. From 700 px wide the card is 560 px wide (620 px from 900 px), for every pointer, not only a mouse. Its top bar has a **Bigger** button (`.qd-ps__max`, `aria-pressed`, also the F key while focus is in the card): it takes the whole screen height, centred and up to 1100 px wide (`qd-ps--big`; on a phone the sheet goes to full height), and the same button gives the usual size back. Beside a part, the bottom right corner has a resize handle (`.qd-ps__rs`, `touch-action: none`): drag it with a finger, the S Pen or a mouse, the top left corner stays where it is, the size stops at 300 by 220 px and at the screen's edges, a double tap goes back to the usual size, and arrow keys change it by 40 px. On a phone the sheet's grip and top bar drag it taller or shorter; dragged right to the top it becomes Bigger, dragged below 180 px it closes. A dragged size (`{w, h}`) and a phone sheet's height (`sh`) are kept on this device in localStorage `qd-ps-size` (device only, not synced) and used the next time any card opens, clamped to the screen then; a sheet reopens no taller than three quarters of the screen, so the part still shows above it. Bigger is not kept: it lasts while that card is open. Turning the screen re-runs `place()`, so the card stays inside the screen at any size, and switches between card and sheet at 600 px. `tests/e2e/specs/partcard.spec.js` checks all of this in Chromium at desktop, Tab S8+ portrait and landscape and phone sizes.

**Docked panel.** The Dock button in the card's top bar (`.qd-ps__dock`, `aria-pressed`, also the D key while focus is in the card) turns the card into a panel beside the diagram: on the right, full height, in landscape (`qd-ps--dock-r`), and along the bottom, full width, in portrait (`qd-ps--dock-b`). The page makes room for it, so the diagram stays in view: `html.qd-dock-r` gives the body a right margin of the panel's width (`--qd-dw`) and `html.qd-dock-b` a bottom padding of its height (`--qd-dh`), the full-screen viewer `.qd-view` stops at the panel, and the floating buttons, pager and pins move over with it. The panel's inner edge (`.qd-ps__edge`, 28 px under a finger) drags it wider or taller by finger, S Pen or mouse, between 300 px and the screen less 320 px (200 px and the screen less 200 px for the bottom panel); a double tap gives the usual size back and arrow keys change it by 40 px. A docked panel is not moved by its top bar and has no Bigger button or corner handle, and a tap on the page leaves it open (Esc, the close button or the Dock button again close or float it). A phone in portrait (under 600 px) keeps its bottom sheet even when docking is on; turning it to landscape docks it again. Docking and the panel's width (`dw`) and height (`dh`) are kept with the card's size in `qd-ps-size` (`dock: 1`), so the next card opens docked at the same size. The panel's rules carry `:not(.qd-pop--sheet)` so the card's width and max-height rules for 700 px and wider cannot override them. `partcard.spec.js` checks docking too: the panel at the edge, the page's margin or padding, a tap outside, the edge drag by finger, S Pen and mouse including far past the limits, full screen, turning the screen, the D key, Esc, and reopening docked at the same size.

A quick ask opens Ask AI already asking (`hl.diagram(...).part(line, rect, run, quote)`): the asked text is `Diagram: <title> · <part line>`, one chat per part, labelled "Diagram part", and the prompt names the part and still sends the whole description and the question's context. **One chat per part.** In a diagram chat, each answer has **Ask about this** and **Save as comment** (the whole-diagram chat saves to `Whole diagram`); selecting words in an answer or a question (finger, S Pen or mouse) and tapping **Ask about this** in the selection toolbar, or **Ask about picked** in the footer, quotes them over the question box (`.ai-quote`, `setQuote`, at most 600 characters; × takes it away), and the next question goes to the same chat with the quote shown in its bubble (`> quote` on the first line of the asked text). Send with a quote and nothing typed asks "Explain this more". Selecting words in a comment inside the card opens that part's chat with them quoted. **Save whole chat as comment** keeps the whole conversation (up to 12000 characters) as one comment. Add to diagram keeps the answer's Markdown.

**Where Ask AI sits.** With Full screen open, Ask AI docks beside the diagram and the view shrinks to make room, so neither covers the other: on the right in landscape (`--pane-w` from 1000 px; `min(52vw, 460px)` below that), along the bottom in portrait (`--qd-aih`, 56 percent of the height, less when the keyboard is up). On the page it keeps the site's usual place. On a short screen (under 520 px tall, a phone turned sideways) the full-screen bar is thinner, the hint line goes and the drawing tools are one row that scrolls sideways, so the diagram keeps most of the height; a card with no room beside its part goes to the side away from it, and the diagram moves once so the part sits in the free space next to the card.

Comments are kept in the diagram's ink value as `{id, t, k: "cm", pt, tx, c, by?, ct, p: "0,0"}` (`pt` the part line, `tx` up to 12000 characters of Markdown, `by` "AI · <model>", "AI chat" or empty for your own note, `ct` the time written), so they are encrypted, synced, backed up and re-keyed with the drawings, are not drawn as ink, not counted as drawing, and are deleted as `del: 1` tombstones; `qdClean` keeps them only with `pt` and `tx`. The ink API adds `comments()`, `addComment`, `editComment`, `delComment`, `toggleNote` and `refresh`. A part with comments gets a numbered marker (`g.qd-cmks` > `g.qd-cmk`, a button for keyboard and screen readers); tapping it opens the card whether or not picking is on. The caption's comment count button opens all of a diagram's comments grouped by part. Comments saved before Dec 14, 2026 on a note still find it (`partEl` compares the note's words). An older copy of the site that saves over a diagram's drawings keeps comments only once it has this change, so update every device.

Because the `data-qp` names come from `qb-diagram.cjs`, every existing and future diagram gets them when the lock workflow re-locks the page, which it does by itself when that script changes on `main`.

**Pen, Paper and swipe on the whole page.** Besides the diagrams, every view of the bank has the site's own Pen (bottom corner: write anywhere on the page, with its lasso, sticky notes and shapes) and the Paper tab on the right edge (rough sheets, pulled in with a swipe from the right edge). Each view keeps its own: an answer or question under `/locked/questions/a/<id>/` (the same place as its highlights), a practice view under `c/<id>/`, a round under `r/<sec>-<round slug>/`, tracking under `t/<sec>/`, the rest under `/locked/questions/`. `penFor(rt)` in `src/qbank.js` sets both up after every `draw()` (`window.__ink(wrap, {path, main: true})`, so Pen mode stays on from one answer to the next, and `rough.setPath(path)`). On a touch screen a sideways swipe on an answer or question goes to the next or previous one (`swipe`, set in `drawAnswer` and `drawQuestion`), never with the S Pen or the Pen on, from the screen edges, or from code, tables, a diagram being drawn on or anything that scrolls sideways. Page Pen marks follow their words (requirement 17): each stroke remembers the character it was written next to and about 25 characters of the words around it, so folding a `details.qa-sec` section or a `.qa-fu` follow-up hides its marks (Chrome keeps a closed section laid out where it would be, so `checkVisibility()` decides, not the element's size), opening it puts them back, and a rewritten answer still finds the words. A mark on a section's title is anchored to its `summary` and stays; one written in the gap under a title hides while that section is folded. How it works is in CLAUDE.md (Pen ink). To test a change, draw under a phrase, then fold, Fold all, open an AI note above it, turn the viewport, reload, and add a paragraph above it, at 1280x900, 800x1280, 1280x800, 412x915 and 915x412: the mark must stay under the same words and nothing may show over another title while folded.

**AI notes on answers.** Notes saved from Ask AI are the shared `.hl-ai` notes of `components.js` (`paint`, `aiNoteFill`), placed inside the item they are about. Three things keep them readable on an answer page: the page's card selectors in `qbank.css` skip anything inside a note (`:not(.hl-ai *)`), a Try it yourself item's words are wrapped in `span.qa-try__t` (by `qbank.js`) so the row can wrap and the note takes a full row under them, and in the card lists the note is pulled back over the card's marker column (`margin-left` equal to the card's left padding, less its right padding, with `max-width: none`). The lists use `grid-template-columns: minmax(0, 1fr)` and `min-width: 0`, so a wide table or code line in a note scrolls inside the note instead of widening the page. `.qa-sec` uses `overflow: clip`, so the sticky Save bar of a note being edited stays on screen. A note longer than about 900 characters folds after its first parts (`.hl-ai__rm`, open ones remembered in localStorage `hl-ai-open`, ids only). Edit (`edStart` and friends in `components.js`) splits the note with `mdUnits`, draws each part as a tappable card and rebuilds the Markdown with `mdKeep`, which drops a whole list group, table or code block when all of its parts are gone and renumbers ordered lists. After a save, `remapInk` tells the pen (`hl-note-moved`) where each block of the note went, so writing anchored inside a note follows its words.

**To change the look,** edit `src/_css/qbank.css` (the block from "The parts of an answer" to "End of the answer", and `.qd-*` for diagrams) and `src/qbank.js`. Section kinds come from `KINDS` in `scripts/qb-answers.cjs`; a new kind also needs a name, subtitle and icon in `SEC_NAME`, `SEC_SUB` and `SEC_ICON` in `src/qbank.js` and a colour in qbank.css. Test with the preview below at phone, tablet and desktop widths, in both themes, and check `document.documentElement.scrollWidth` stays at the screen width.

**Preview without the password.** After a site build (`blargh --in src --out html`, in a copy of the repository if you like), `node scripts/question-bank.cjs preview <id> --site html` writes `private/question-bank/preview/<id>.page.html`: one page with the built CSS and `src/qbank.js` inlined, the answer exactly as the site draws it, and Light and Dark buttons. It holds answer text, so it stays in `private/`.

## Changing the answer page, step by step

Every change to the answer page follows the same loop: find the one place to change (table below), change only that, preview, smoke test, look at the diagrams as pictures, then put it live when the owner says so. Don't read whole files to find things: `grep -n` for the class or function name in the table.

| To change | Where | Look for |
| --- | --- | --- |
| A section's colour, card style or spacing | `src/_css/qbank.css` | `.qa-sec--<kind>`, `.qa-sec__*` |
| Size, spacing and line length of answer text | `src/_css/qbank.css` | `.qa .prose`, `--qa-read` |
| Text size in diagrams | `scripts/qb-diagram.cjs` and `src/_css/qbank.css` | `FL`, `FS`, `FE`, `FG`; `.qd-l`, `.qd-s`, `.qd-et`, `.qd-note`, `.qd-gl` |
| How wide a diagram stays on a phone | `src/_css/qbank.css` | `.qd-scroll svg` `min-width` |
| Diagram pen: tools, colours, widths, eraser | `src/qbank.js` | `INK_C`, `INK_W`, `diagramInk`, `inkTools`, `inkFigure` |
| Full screen diagram viewer | `src/qbank.js` | `openDiagram` |
| Ask AI on a diagram and its notes | `scripts/qb-diagram.cjs`, `src/qbank.js`, `src/components.js` | `desc`, `data-qd-desc`; `diagramAsk`, `addNote`, `fitBox`, `clampMove`; `hl.diagram`, `DG_TASKS`, `todg` |
| What Ask AI is told, picking a part, comments on parts | `scripts/qb-diagram.cjs`, `src/qbank.js`, `src/components.js`, `src/_css/qbank.css` | `data-qp`; `answerCtx`, `partAt`, `partSheet`, `cmMarks`, `addComment`; `ctxOf`, `lensOf`, `DG_LENS`, `DGP_TASKS`, `tocm`; `.qd-ps`, `.qd-cmk` |
| Where drawings are saved | `src/components.js` | `window.__qdInk`, `qdClean` |
| Try-first gate, follow-up marks, self-check | `src/qbank.js` | `setGate`, `qa-fu`, `qa-mc` |
| A new section kind | `scripts/qb-answers.cjs` and `src/qbank.js` | `KINDS`; `SEC_NAME`, `SEC_SUB`, `SEC_ICON` |
| A new icon or logo | `scripts/qb-icons.cjs`, `scripts/qb-logos.json` | see "Diagrams" |

**Recipe 1: check any change without a browser.** There is no password and often no browser in an AI session, so:

```terminal
❯ blargh --in src --out html
❯ node scripts/question-bank.cjs preview 88926597d5 --site html
❯ NODE_PATH=/tmp/jd/node_modules node scripts/qb-smoke.cjs private/question-bank/preview/88926597d5.page.html
❯ node scripts/qb-preview.cjs private/question-bank/answers/88926597d5.md
❯ python3 -c "import cairosvg; cairosvg.svg2png(url='private/question-bank/preview/88926597d5-1.svg', write_to='/tmp/d1.png', output_width=1400)"
```

The build may be done in a copy of the repository. `qb-smoke.cjs` opens the preview in jsdom (install it once with `npm install --prefix /tmp/jd jsdom`; it is not a site dependency) and checks the sections, the gate, the self-check, the diagram pen and the Ask AI notes (description, button, Add to diagram, Move and its edge limits, undo, eraser, a long or empty answer, full screen), exiting 1 on a failure. It does not call the AI: there is no key in a preview. The PNG is how you look at a diagram: open it with your image tool and check that no label overlaps a box, a line or another label. The answer files come from `fetch` (see "Full answers"). Everything under `private/` stays out of git.

**Recipe 2: make it more readable.** These are the floors; never go smaller:

- Answer text: 17 px (`1.0625rem`) with line height 1.75 on tablets and computers, about 16.3 px with 1.72 on phones, lines at most `--qa-read` (68 characters), paragraphs `0.85em` apart, list items `0.45rem`, table cells padded `0.55rem 0.75rem`.
- Diagram text: labels 15 px, sub lines, edge labels and notes 12.5 px, group labels 12 px. A diagram on a phone stays at least 78% of its full width (it scrolls sideways) so labels stay about 12 px; Full screen zooms further.
- Edge labels use the text colour, not the muted one, so they read on both themes.

To change a diagram size, change the constant in `qb-diagram.cjs` and the matching rule in `qbank.css` together (box sizes are worked out from the constants), then redraw every answer's diagrams with `qb-preview.cjs` and look at each PNG, because bigger text wraps sooner. The lock workflow redraws the live page from the answer files, so no answer file needs to change.

**Recipe 3: change a section's look.** Edit its block in `qbank.css`; keep colours as `--qa-c` so light and dark both work, and test both with the preview's Light and Dark buttons.

**Recipe 4: change the diagram pen.** Colours are `INK_C` (`"fg"` means the page's text colour, so it shows on both themes), widths are `INK_W`, tools are `INK_T` with their icons in `INK_ICON` (20 by 20 outline paths). A new tool needs an entry in `INK_T`, its drawing in `inkEl` (and `shapeLines` for a shape, so the eraser can hit it), and its `k` added to `QD_KINDS` in `components.js`, or `qdClean` drops it when it is saved. The S Pen eraser end (`buttons & 32`) and side button (`buttons & 2` on a pen) rub out in `sideErase()`. A finger never draws in the answer (it scrolls) and pans or pinches in Full screen. Keep the saved format `{id, t, c, w, p, k?, tx?}` and the `del: 1` tombstones: sync and backup depend on them. Run `qb-smoke.cjs` after any change: it draws, rubs out part and all of a stroke, undoes and redoes, draws an arrow, a highlight and text, clears and opens Full screen.

### Putting a change live

Only when the owner has said to (for example "Put it live"). On the work branch:

1. Run `node scripts/check-code-blocks.cjs` and recipe 1, then commit and push the branch. The **Check** workflow builds the site the same way the deploy does; wait for it to pass (`gh api "repos/haranloga/haranloga.github.io/actions/runs?per_page=5" --jq '.workflow_runs[] | [.name,.head_sha[0:7],.status,.conclusion] | @tsv'`).
2. `git fetch origin main` and merge it if it moved (another session may be working on the site), push again, and wait for Check again.
3. Fast-forward main: `git push origin <branch>:main`. **Build and Deploy** publishes the site. When the push touches `question-bank/`, `scripts/question-bank.cjs`, `qb-answers.cjs`, `qb-diagram.cjs`, `qb-icons.cjs`, `qb-logos.json` or the workflow itself, **Lock question bank** also runs: it fetches the answers, rebuilds and encrypts the page, commits `src/locked/questions`, and that commit deploys again. Its log says how many full answers it built ("9 full answers").
4. No cache step is needed: `qbank.js` and the CSS are loaded with a version hash, and open pages offer Reload.

An answer file change goes to meganotes first (branch `claude/project-thread-wjtjm2`, see "Where answers live"), then `answers --from` records it here, then the steps above.

## Commands

Run from the repository root.

```terminal
❯ node scripts/question-bank.cjs fetch
❯ node scripts/question-bank.cjs update --dry-run
❯ node scripts/question-bank.cjs update
❯ node scripts/question-bank.cjs update --more 10 --dry-run
❯ node scripts/question-bank.cjs review
❯ node scripts/question-bank.cjs status
❯ node scripts/question-bank.cjs find "design a rate limiter"
❯ node scripts/question-bank.cjs same main:1d4e7cf44d main:5c96cf61b1
❯ node scripts/question-bank.cjs move main:fa14d91e13 "CI/CD & IaC"
❯ node scripts/question-bank.cjs drop main:0123456789 --reason "not an interview question"
❯ node scripts/question-bank.cjs answers --from ../meganotes/question-bank-answers
❯ node scripts/question-bank.cjs audit 88926597d5 --from ../meganotes/question-bank-answers
❯ node scripts/question-bank.cjs build --password-file private/courses.password.txt
❯ node scripts/question-bank.cjs preview 88926597d5 --site html
❯ node scripts/qb-preview.cjs private/question-bank/answers/88926597d5.md
❯ node scripts/qb-preview.cjs --gallery
❯ node scripts/qb-preview.cjs --list
❯ NODE_PATH=/tmp/jd/node_modules node scripts/qb-smoke.cjs private/question-bank/preview/88926597d5.page.html
```

- `fetch` takes the newest daily backup of meganotes (the `app-backups` release of `haranloga/meganotes`, read with `gh`) and writes `private/question-bank/bank.json`. Use `--url http://localhost:3000` instead when meganotes runs on this computer, or `--zip <file>` for a backup you downloaded. It also downloads the full answers from meganotes (see "Full answers").
- `fetch --snapshot` reads the bank from `question-bank-data/bank.json.gz` in meganotes instead of the backups release (the workflow does this). `snapshot --to <meganotes folder>` writes that file from the current `bank.json`; commit and push it in meganotes after every `update`.
- `answers --from <folder>` checks answer files and records their ids in `question-bank/answers.json`.
- `audit <id | file> [...] [--from <folder>]` is the strict review of an answer (`scripts/qb-audit.cjs`): the page's checks plus the sections each round needs, the counts per section, the bank's exact wording for the question and every related question (when `bank.json` is fetched), em-dashes, code fence languages, diagram style, self-check questions that only test memory, filler words and template text left in. It exits 1 on a FAIL, then lists every line that states a fact (to source, one by one), the round's edge-case checklist and the pointer to the score sheet. ANSWER-GUIDE.md "The strict process for every model" says how to use it. It prints answer text to the terminal only.
- `update` ranks everything again and writes the ledger: new questions that rank inside a round's top 100 come in (at most 25 a round a month), and new role picks fill roles that have fewer than 30. Run it with `--dry-run` first to see the counts.
- `update --more N [--round "<round>"]` adds up to N more questions to every round (or one): the next best not yet on the page. See "Adding more questions to every round".
- `review` writes `private/question-bank/review.md`: every question on the page by round, with its id. Read it to find repeats and misfiled questions.
- `same A B` records that A is another wording of B, `move` files a question under another round, `drop` takes one off the page. Each is saved in `question-bank/review.json` and holds every month after. Run `update` after `same` so the ledger records it.
- `preview <id>` writes one answer as a page to open in a browser (see "How an answer page looks and works"). `qb-preview.cjs` draws an answer's diagrams, with `--gallery` every icon and logo, and with `--list` prints their names. `qb-smoke.cjs` tests a preview page without a browser (recipe 1).
- `build` writes the encrypted page. It needs the library password file, and refuses any password that does not open the library. `--skip-unchanged` leaves the page alone when its questions and answers are the same as last time (the build date and the backup's name don't count), so the workflow makes no empty commits.

## Monthly update

Nothing runs on a schedule: the owner updates the question banks in meganotes, then asks: "Update the interview question bank on haranloga.github.io by following QUESTION-BANK.md".

1. `git pull`, then `node scripts/question-bank.cjs fetch`. Check that the date of the backup it names is after the owner's update; if not, ask them to run a backup in meganotes or use `--url`.
2. `node scripts/question-bank.cjs update --dry-run`, then `update`.
3. `node scripts/question-bank.cjs review` and read the new questions (they have this month's date in the ledger). Merge repeats with `same` (also across rounds and sections: then they share one mark), fix rounds with `move`, remove junk with `drop`, then `update` again.

   **Quality bar for new questions.** Every question that comes in must be worth knowing for a real interview: one that companies actually ask (or a clear, well-known variant of one), specific enough to answer, and not already on the page in other words, in any round or section. `drop` anything that is a fragment, a heading, a quiz or trivia item, a vague prompt ("tell me about Kubernetes"), a company-internal detail, or a near copy of an existing question; merge near copies with `same` so they share one mark. Fewer good questions beat a full round: leave a round short rather than pad it.

   Never change or replace a question that already has a full answer (`question-bank/answers.json`) during an update.
4. `node scripts/question-bank.cjs snapshot --to <meganotes folder>`, then commit and push `question-bank-data/bank.json.gz` in meganotes (branch in `ANSWERS_REF`). The workflow locks the page from this copy, so do it before the next step.
5. Commit `question-bank/` and push to `main`. This holds only ids, so it is safe anywhere.
6. The push starts the "Lock question bank" workflow, which locks the page and deploys it (see "Locking on GitHub"). Check that the run succeeded. Never ask the owner for the password, and don't give them commands to run unless the workflow can't run.

## Adding more questions to every round

New questions do not arrive by themselves: nothing runs on a schedule. They come in when the owner asks, either as the monthly update above or as "more questions". The owner sends one line, for example:

- "Add 10 more questions to every set in the question bank, following QUESTION-BANK.md"
- "Add 10 more System Design questions to the question bank, following QUESTION-BANK.md"

Do this:

1. `git pull`, then `node scripts/question-bank.cjs fetch` (the newest bank copy and answers).
2. `node scripts/question-bank.cjs update --more 10 --dry-run` shows how many each round would get. `--more N` adds up to N questions per round (and per section: the main list and AI engineer): the next best ones by the same ranking, never one already on the page or a repeat of one, so nothing comes twice. Add `--round "System Design"` for one round only (the other rounds stay as they are). A round whose bank has no more questions gets fewer or none: the dry run's `of N distinct` is all the bank holds for it. Say so in your report; more come only when the owner adds questions to that bank in meganotes.
3. Run it without `--dry-run`, then `node scripts/question-bank.cjs review` and hold every new one (this month's date in the ledger) to the quality bar in "Monthly update": `same` for repeats, `move` for the wrong round, `drop` for anything below the bar. Then run plain `update` (never `--more` again, which would add another N). A dropped question is not replaced: fewer good questions beat a padded round.
4. Steps 4 to 6 of "Monthly update": snapshot to meganotes, commit `question-bank/` and push to `main`; the workflow locks and publishes the page. Questions added this way get no full answers by themselves; the owner asks for those by link or id.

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
