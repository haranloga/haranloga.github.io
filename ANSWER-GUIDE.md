# Writing a full answer, section by section

This guide is for any AI model or person who writes or improves a full answer in the interview question bank (`/locked/questions/`). [QUESTION-BANK.md](QUESTION-BANK.md) says where answers live, how they are checked and how they go live. This file says what makes each section of an answer good. Read it before you write a single line, and use the checklists at the end of each part before you push.

Every example here is made up for this guide. Never copy text from the bank or from an existing answer into this repository: question and answer text only ever reach this repository inside the encrypted page (QUESTION-BANK.md, rule 1).

## The standard

The owner studies from these answers before real interviews. An answer is a complete lesson that someone can learn from without opening another tab, and that they can say out loud in the room. Hold every answer to these five things:

1. **Correct and current.** Name real tools, standards, limits and versions. Never invent a number, a benchmark or a quote. When a figure depends on the setup, give a range and say what it depends on. If you are not sure something is still true, check it on the vendor's or standard's own site before you write it.
2. **Specific to this question.** A rate limiter answer talks about rate limiting, with token buckets, keys, headers and the race on the counter. Generic advice ("think about scalability") belongs nowhere.
3. **Shaped for learning.** The reader tries first, reads the answer, says it out loud, answers follow-ups, then tests themselves. Each section has one job in that loop; don't make one section do another's job.
4. **Readable on a phone.** Short paragraphs, tables for comparisons, numbered steps for processes, bold for the one phrase per paragraph that matters. No walls of text.
5. **Plain English, no em-dashes.** Write the way a strong senior engineer talks to a colleague. Use a colon or a new sentence where you would reach for a dash.

## The strict process for every model

This is the required way to write or improve an answer for **Claude Sonnet 5.5, Haiku, and any lighter, faster or smaller model**, and the recommended way for every model, Opus included. Its aim is an answer as accurate and complete as a careful Opus 5.5 answer. Follow the steps in order, and don't skip or merge steps to save time or tokens: a shorter, correct answer is better than a longer one with a wrong fact. Each step ends with something you can show.

**Step 0. Read, don't skim.** Read "The owner's requirements" in QUESTION-BANK.md, "The standard" above, and this section to the end. Then read **one finished answer of the same kind**, start to end, in meganotes' `question-bank-answers/` (read it for shape and depth only; never copy its text or facts):

| Round kind (`audit` prints it) | Rounds | Read this answer |
| --- | --- | --- |
| design | System Design, ML System Design, Security Design, LLD, Decomposition, OOP, Take-home | `88926597d5` |
| threat | Threat Modeling | `1e2ec17e1e` |
| ops | Incident Response, Troubleshooting | `2a6a399641` |
| concept | CS Fundamentals, Linux & Networking, Cloud, Kubernetes, Observability, CI/CD & IaC, Security, AI / LLM, AI Security, Secure Code Review, Learning, Other | `511366566f` |
| coding | Coding | `c05e10100b` |
| people | Behavioral, HR, Customer Scenario | `046169357d` |

**Step 1. Pin the question.** `node scripts/question-bank.cjs find <id>` gives the exact wording and round. Copy the wording into the front matter character for character. If the id is in `question-bank/answers.json`, only the owner naming it lets you change it.

**Step 2. Outline before prose.** Write a short outline in your working notes (never in this repository), with these five headings, before you write any section:

1. *What a strong candidate must cover*: the coverage list for this round kind from "Accuracy and coverage review", and every item of the round's edge-case list below.
2. *Numbers*: every number the answer will need (scale, limits, defaults, versions, complexity), each marked "to check".
3. *Components or steps*: the boxes of the diagram, or the steps of the process, or the parts of the algorithm.
4. *Trade-offs*: at least two real choices, what each gives and what it costs.
5. *Traps*: the wrong answers people give, which become "Mistakes to avoid saying" and self-check options.

**Step 3. Check every fact before it goes in.** For each item marked "to check", open the primary source: the official documentation (kubernetes.io, docs.aws.amazon.com, learn.microsoft.com, the vendor's own docs), the RFC, the standard (NIST, OWASP, PCI DSS, MITRE ATT&CK), or the original paper. Search results and snippets are leads, not sources: read the page itself. Write the source link next to the fact in your notes. Then:

- Confirmed: it goes in, with the version when it changes between releases ("stable since v1.25").
- Can't open any reliable source: it does not go in. Reword it as an estimate with the arithmetic shown, or drop it.
- Two sources disagree: use the vendor's own current docs, and say "as of" with the version.
- Never fill a gap from memory, never invent a benchmark, a quote, an incident, a CVE number or an ATT&CK id.

**Step 4. Write the sections in order**, from `templates/question-bank-answer.md`, keeping to "The sections, in order" below and its counts. Write The answer first in full, then build the other sections from it so they agree: the spoken answer says what The answer says, the follow-ups go one level deeper, the takeaways summarise it, the self-check tests applying it.

**Step 5. Cover the edge cases.** Go through the round's list below, one line at a time. For each, either point to where the answer covers it, or add it to the section it belongs in (usually a row in a table, a follow-up or a `> [!warn]`). A design answer that never says what happens when the database is down is not finished.

**Step 6. Diagrams.** Only for the parts that need a picture (see "Diagrams in an answer"). Render with `node scripts/qb-preview.cjs <file>`, convert the SVG to PNG if you can't view SVG, and **look at the picture**. Fix any label that touches a line, a group border or another label, then render and look again. Don't claim a diagram is clean without having looked at it.

**Step 7. Run the audit.** `node scripts/question-bank.cjs audit <id> --from <answers folder>`. It:

- runs the page's own checks and the scripted checks (sections for the round, counts, the bank's exact wording for the question and every related question, em-dashes, code fence languages, diagram style, self-check questions that only test memory, filler words, template text left in), and exits 1 on any FAIL;
- lists every line that states a fact (a number, a version, a default, a limit, a standard), so you confirm each one has a source from step 3;
- prints the round's edge-case list for step 5.

Fix every FAIL. Fix each warning, or say in your report why it stays. Passing the audit is necessary but never enough: it can't tell a true fact from a false one.

**Step 8. Score it** with the sheet in "Score before you push", honestly, as a strict reviewer would. Push only at 20 out of 20.

**Step 9. Publish and report** as QUESTION-BANK.md "Writing or changing the answer to one question" says. In the report to the owner, give the title, what you checked and against which sources, and anything you dropped or left as unchecked.

### Edge-case checklists by round kind

The same lists are printed by `audit`. Cover every line, or say in your report why it does not apply.

**Design** (System Design, ML System Design, Security Design, LLD, Decomposition, OOP, Take-home)

- Requirements split into functional and non-functional, with the numbers asked for: users, requests a second, data size, latency target, availability.
- Estimates with the arithmetic shown: average and peak, read to write ratio, storage per day and per year.
- The data model and API, and which store holds what, with the reason.
- Failure of every stateful part: what the user sees, what is lost, how it recovers (retries with backoff, idempotency keys, dead-letter queue).
- Consistency: where strong, where eventual, the race or double count that results, and how ordering and duplicates are handled.
- Hot keys and skew: a celebrity, a big tenant, a hot partition, and the fix.
- Multi-region or not, and why: latency, data residency, failover, how much data a failover can lose and how long it takes.
- Security and abuse: authentication, authorization, rate limits, input validation, secrets, and what a malicious user tries.
- Cost: the biggest line item and one way to cut it.
- Observability: the two or three metrics and alerts that prove it works.
- Trade-offs named with what was given up, and what to build first versus later.
- ML System Design also: data and labels, offline and online metrics, training and serving skew, drift, feedback loops, rollback of a model, evaluation before launch.

**Threat Modeling**

- Scope, assets and attacker profiles: outside attacker, malicious user, insider, compromised supplier.
- A data-flow diagram with every trust boundary drawn and labelled.
- STRIDE (spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege) for each component and boundary, not only the obvious ones.
- Insider threat and admin access: who can read or change what, break-glass access, two-person rules.
- Supply chain: dependencies, build pipeline, images, third-party APIs and SDKs.
- Secrets and keys: where they live, rotation, what one leaked key exposes.
- Logging and detection: what each attack leaves behind, which alert fires, who responds.
- Mitigations ranked by likelihood, impact and effort, each with an owner.
- Residual risk: what is accepted and why, and when the model is reviewed again.
- Abuse of legitimate features (business logic), not only technical attacks.

**Ops** (Incident Response, Troubleshooting)

- Triage order: impact and scope first; stop the bleeding (roll back, fail over, rate limit) before the root cause.
- Signals at each layer (client, DNS, load balancer, app, database, network, host), with the exact command or metric.
- The likely causes, and one check that tells each apart.
- Recent changes (deploys, config, certificates, quotas) checked early.
- Communication: who is told, how often, what the status page says.
- For a security incident, evidence kept (logs, disk, memory) before anything is wiped.
- The fix, then prevention: an alert that would have caught it, a test, a runbook, a blameless review.
- What you check next when the first guess is wrong.

**Concept** (CS Fundamentals, Linux & Networking, Cloud, Kubernetes, Observability, CI/CD & IaC, Security, AI / LLM, AI Security, Secure Code Review, Learning, Other)

- What it is in one sentence, then how it works underneath.
- Defaults and limits with their source and version.
- When to use it and when not, with the alternative named.
- What breaks at scale, under failure, with misconfiguration and with an attacker.
- The common misconceptions, each with the correct version.
- The security angle: what an attacker does with it or against it, and the control.
- A concrete example (config, command or code) that can be run, with a language on every fence.
- How to verify it works: a command, a metric or a test.

**Coding**

- Inputs at the limits: empty, one element, two elements, all the same, already sorted, reverse sorted.
- Duplicates, negative numbers, zero, and the largest and smallest values the constraints allow.
- Overflow past 32 or 64 bits, and the language's integer behaviour.
- Invalid input: what the constraints allow, and what the code does with it.
- Every code path traced by hand on the examples and on one edge case, with the output stated.
- Time and space complexity proven (what each loop does and why it ends), and the brute force for contrast.
- The code runs as written in the stated language: names, imports, the ends of every range.
- A short "How to explain it" subsection in The answer, in place of The spoken answer.

**People** (Behavioral, HR, Customer Scenario)

- STAR shape (situation, task, action, result), with the result measured.
- Your own actions, said with "I", not only the team's.
- The conflict, mistake or trade-off told honestly, with what you learned and changed.
- A second example ready, and a version for a failure.
- No confidential names, numbers or blame.
- The company's values or the role's needs tied in, briefly.

### When to stop and ask for an Opus review

Stop, don't push, and tell the owner the answer "needs an Opus review", saying why, when any of these is true:

1. A fact the answer depends on can't be confirmed from a primary source, and the answer would be wrong or thin without it.
2. Two primary sources disagree and you can't tell which is current.
3. The topic changed in the last year (a new release, a deprecation, a new standard) and you aren't sure your sources are the latest.
4. The question is ambiguous enough that two strong answers would differ, and the bank's wording doesn't settle it.
5. After two rounds of fixes, the score is still below 20 out of 20, or `audit` still has a FAIL you don't understand.
6. A diagram still has overlaps after two layout attempts.
7. You are short on context or time and would have to cut a step.

Push the answer file to meganotes only when it passes; an answer that needs a review stays in your working notes, never on the answers branch, because the lock workflow publishes whatever is there.

## Before you write

Start from `templates/question-bank-answer.md` in this repository: it has every section in the right format and a ready system diagram to adapt. `node scripts/qb-preview.cjs --list` prints the icon and logo names. QUESTION-BANK.md, "Reuse, don't rebuild", lists what else already exists, so nothing is made twice.

1. **Find the exact question.** `node scripts/question-bank.cjs find "<words>"` gives the id, the round and the wording the bank has. The file name is the 10-character progress id.
2. **Read `question-bank/answers.json`.** An id listed there already has an answer: change it only when the owner asks for that question by id or link.
3. **Decide the level and the time.** Who is this pitched at (mid-level backend, senior security engineer) and how long does this round usually run? Both go in the front matter and shape the depth.
4. **Look up what you'd otherwise guess.** Current limits, defaults, versions, standards (an RFC, an OWASP item, a MITRE ATT&CK technique, a cloud quota). A wrong fact in an answer gets repeated in an interview.
5. **Pick the related questions.** `find` a few words from neighbouring topics and note the bank's exact wording of three to six questions that share the same core idea.

## The front matter

```markdown
---
id: 1a2b3c4d5e
round: System Design
question: The question exactly as the bank words it.
level: Mid to senior backend engineer
time: 45 minutes
updated: 2026-12-14
---
```

`id`, `round` and `question` must match the bank. `updated` is the day you last changed the answer in a meaningful way.

## The sections, in order

The page shows each section as a folding card with its own colour, icon and subtitle, in this order. Only **How the interviewer asks it** and **The answer** are required. Leave out a section that does not fit the round (see "Which sections each round needs").

### 1. How the interviewer asks it (blue)

**Its job:** put the reader in the room. They should hear the question the way it is really asked, with the numbers and constraints that change the design.

**It must hold:**

- The scenario as the interviewer says it, in a quote (`> `), with scale, constraints and context: users, requests per second, latency target, data size, team or business context.
- `Other ways you'll hear it:` followed by a list of two or three other phrasings. The page draws these as chips.
- `What they are really checking:` followed by a list of three to five skills the question tests. The page draws these with ticks.

**Good:**

```markdown
> "We run a parking app in 40 cities. Drivers open it to see free spaces near them, and garages
> report each car in or out. Design the service that shows live availability. Assume 2 million
> drivers a day and about 3,000 garages."

Other ways you'll hear it:

- "Design a live occupancy counter for many locations."
- "How would you show near real-time stock across thousands of stores?"

What they are really checking:

- Whether you ask how fresh the number must be before choosing a design.
- How you handle many writers updating one counter.
- What you do when a garage stops reporting.
```

**Weak:** `> "Design a parking system."` with nothing else. It has no scale, no constraint, and doesn't say what the interviewer is listening for.

**Check:** a quote with real numbers; two or three other phrasings; three to five things they check, each one a skill, not a topic name.

### 2. Try it yourself (pink)

**Its job:** make the reader think before they read. The page locks every section after this one until the reader taps **Show the answer**, the first time they open the question. A 10-minute timer is there to keep them honest.

**It must hold:**

- One sentence: how long to spend and what to do ("Give yourself 10 minutes and a blank page...").
- Four to six `- [ ]` tasks. Each is something concrete to write or draw that the answer later covers: the numbers to pin down, the main path to sketch, one hard decision to make, one failure to plan for, the metric to name.
- One `> [!tip]` with a nudge for someone who is stuck. A nudge, not the answer.

**Good task:** `- [ ] Decide what the app shows when a garage has sent nothing for 10 minutes, and say why.`

**Weak task:** `- [ ] Think about the design.` It can't be done, and it can't be checked against the answer.

**Check:** every task matches something the answer explains; no task gives the answer away; the tip helps without solving.

### 3. How to approach it (violet)

**Its job:** the plan for the time in the room, so the reader never freezes or rambles.

**It must hold:**

- A table with three columns: minutes, step, what you say. Five to seven rows that add up to the round's length.
- Optionally a short numbered list of the steps in order, if the table needs it.
- One `> [!tip]` with the opening line that sets the right tone in the first minute.

**Good row:** `| 0 to 5 | Requirements | "Before I draw anything: how fresh does the count need to be, a few seconds or a minute?" |`

**Weak row:** `| 5 | Design | Design the system. |` It doesn't say what to say.

**Check:** the minutes add up; each row has words the reader could say; the opening line is a real sentence.

### 4. The answer (indigo)

**Its job:** the full, correct answer, deep enough that a strong interviewer would be satisfied.

**It must hold:**

- Numbered subsections (`### 1. Requirements`, `### 2. Estimates`...). The page turns each number into a badge, so number every `###` here.
- Tables for any comparison of options (columns: option, good at, bad at, choose it when).
- Real commands, code or config where they make it concrete, in fenced blocks with a language.
- Callouts where they help: `> [!note]` for a detail worth knowing, `> [!warn]` for a trap, `> [!key]` for the one idea of a subsection.
- Diagrams where a picture beats words (see "Diagrams in an answer").
- A last subsection on what you would build first or what you'd do with more time, when it fits.

**By round:**

| Round | The answer covers |
| --- | --- |
| System Design, ML System Design | Requirements (functional and not), estimates with the arithmetic shown, high-level design with a diagram, the hard part in depth, data model, scaling, failure handling, monitoring, what to build first |
| Coding | The idea in two sentences, a brute force and its cost, the better approach and why it works, clean code in Python (and a second language if useful), time and space complexity, edge cases and test cases |
| Security Design, Threat Modeling | Assets and trust boundaries (a diagram), threats by category (STRIDE or ATT&CK, named), controls for each, detection, what you'd ship first |
| Incident Response, Troubleshooting | First five minutes, how to narrow it down (with real commands), the likely causes in order, the fix, how to stop it happening again |
| Behavioral, HR | What the question is really asking, a STAR template, one clearly marked example, what makes it strong, what to avoid. Never invent facts about the owner |
| CS Fundamentals, Linux & Networking, Cloud, Kubernetes | The concept from first principles, a worked example, real commands or config, the common confusion, a short comparison table |

**Good:** "Each garage's count lives in one Redis hash. A car entering runs `HINCRBY garage:812 used 1`, which is atomic, so two gates updating at once can't lose a car."

**Weak:** "Use a cache for performance and a database for persistence." It is true of almost every system and teaches nothing.

**Check:** every claim is specific and checkable; the arithmetic in estimates is shown; options are compared in a table; every diagram renders cleanly (`node scripts/qb-preview.cjs`); nothing is invented.

### 5. The spoken answer (teal)

**Its job:** what to say out loud, in the first person, in about two to three minutes. The page shows it as a speech bubble.

**It must hold:** three to five short paragraphs in natural speech: the framing, the main design, the hard part and the trade-off, how it fails safely, and a closing line that invites the next question. No bullet points, no tables.

**Good:** "I'd split this into two parts: counting cars as they come in, and showing that count to drivers. Counting has to be exact, so every gate event goes through one atomic counter per garage..."

**Weak:** a copy of the answer's bullet points, or "In conclusion, this design is scalable and reliable."

**Check:** read it aloud; it takes two to three minutes; it sounds like a person; it covers the trade-off.

### 6. Follow-up questions (amber)

**Its job:** the questions a good interviewer asks next. The reader tries each one before tapping it open, then marks Got it or Not yet.

**It must hold:** five to eight `### Question?` headings, each with a short, exact answer under it (two to five sentences, or a small table or code block). Order them from the most likely to the hardest.

**Good:**

```markdown
### A garage loses its network for an hour. What do drivers see?

The count freezes at its last value, which drifts from the truth as cars come and go.
Mark the garage as "not live" after 10 minutes without a heartbeat and show the age of the number,
then reconcile from the garage's own log when it reconnects.
```

**Weak:** `### What about scalability?` with "Add more servers." It is not a real follow-up and the answer is not exact.

**Check:** each question is one an interviewer really asks; each answer is short, exact and right; none repeats the main answer word for word.

### 7. Related questions (gray)

**Its job:** link the reader to questions that share the same core idea.

**It must hold:** a plain list of three to six questions, each copied exactly as the bank words it (`find` shows the wording), so the page can link each one to its own page.

**Check:** every line is the bank's exact wording; none is the same question as this one.

### 8. Cross-cutting points that score extra (green)

**Its job:** the details that make an interviewer think "this person has done it for real".

**It must hold:** four to seven short bullets, each one concrete: a metric you'd watch, an operational habit, a cost point, a security or privacy point, a rollout practice.

**Good:** `- Show the age of every number on screen ("updated 40 s ago"), so a stale count is visible instead of wrong.`

**Weak:** `- Think about security.`

### 9. Mistakes to avoid saying (red)

**Its job:** the things that lose points, so the reader doesn't say them.

**It must hold:** four to seven short bullets. Each names the mistake and, after a colon, why it is wrong or what to say instead.

**Good:** `- "We'll just use a SQL counter": every gate then locks the same row, so say how you avoid the hot row.`

**Weak:** `- Don't be wrong.`

### 10. Key takeaways (gold)

**Its job:** the few things to remember a week later.

**It must hold:** a numbered list of four or five items. Each starts with a **bold phrase** of a few words, then one sentence. Together they summarise the whole answer.

**Good:** `1. **Exact counts need one writer.** Every gate event goes through one atomic counter per garage; reads can come from a cache.`

**Weak:** `1. Caching is important.`

**Check:** someone who reads only these five lines could rebuild the outline of the answer.

### 11. Self-check (cyan)

**Its job:** test understanding, not memory. The page shows each question with tappable options, marks the pick right or wrong and shows the reason, then gives a score.

**It must hold:** three to five questions. Each is a `### ` heading with a short scenario and a question, then three or four options as `- [x]` (exactly one) and `- [ ]`, then a line starting `Why:` that explains the right option and why each wrong one is wrong.

Every question follows the "always advanced" rule in CLAUDE.md: apply the idea to a new case, an edge case, a trade-off, "what breaks if", or spotting the bug. Never "What is X?". Make the wrong options things a reasonable person might pick.

**Good:**

```markdown
### Two gates report the same car within 50 ms, because a sensor fired twice. The count is now one too high. What is the most robust fix?

- [ ] Ignore any event that arrives within one second of another.
- [x] Give each gate event an id and make the counter update idempotent on that id.
- [ ] Recount every garage from scratch once an hour.
- [ ] Use a database transaction around every update.

Why: A unique event id lets the counter drop the duplicate exactly. A time window also drops real cars that arrive close together, an hourly recount leaves the error on screen for up to an hour, and a transaction doesn't know the second event is a duplicate.
```

**Weak:** `### What is Redis?` with options that are obviously wrong.

**Check:** exactly one `[x]` per question; a `Why:` line for every question; each wrong option is tempting; the answer is in the answer above.

## Diagrams in an answer

The language is in QUESTION-BANK.md, "Diagrams". How to use it well:

- **One picture per idea.** One diagram for the whole system, then one for each hard part (the write path, the failure path, the learning loop). Put each in the subsection it explains.
- **Use `style icons` for architecture.** Readers recognise a database cylinder, a queue, a bucket and gears faster than a box with a word in it. Keep box style for flows and decision steps.
- **Real products as logos** (`logo=kafka`) only when the answer names that product. Otherwise use the generic icon (`icon=stream`).
- **Group by responsibility** (`group purple "Write path" ...`) so the reader sees the parts of the design, not just the parts of the system.
- **Colour means something.** Pick one colour per kind of flow (for example red for the fraud or failure path, teal for the offline loop) and say it in the title or a note.
- **Label every edge with what moves** ("gate event", "count", "labels"), and make async edges dashed (`~>`).
- **Six to twelve nodes.** More than that is two diagrams.
- **Render and look.** `node scripts/qb-preview.cjs private/question-bank/answers/<id>.md` and open the result. Fix overlapping labels before you push.

- **Every diagram in the new style.** Architecture, data flow and troubleshooting diagrams all use `style icons` with the shared icons and logos. A plain boxes-only diagram from before the redesign is converted when you touch its answer: same nodes, edges and meaning, new style, then render and look.

## Accuracy and coverage review

The owner wants every answer accurate, clearly explained and covering all or most of what matters for its topic. Review an answer this way when you write it, and when you are asked to check or improve one:

1. **Facts.** List every number, limit, default, version and named behaviour in the answer (a service quota, a protocol detail, a latency, a complexity). Check each against a reliable source: the official documentation, the RFC or paper, or a well-known engineering write-up. Fix what is wrong, and drop what you cannot check instead of guessing. Write estimates as estimates ("about", "on the order of") with the arithmetic shown.
2. **Coverage.** Write down what a strong candidate would cover for this question: for a design, requirements, scale estimates, the API or data model, the core design, the hard parts, failure handling, security, cost and trade-offs; for troubleshooting, the triage order, the signals to read at each layer, the likely causes and how to tell them apart, the fix and the prevention; for a concept, what it is, how it works underneath, when to use it and not, and the common pitfalls. Add what is missing to the section it belongs in, briefly.
3. **Clarity.** Each section opens with its point. Terms are explained the first time they appear. Steps are numbered when order matters. A reader who has not seen the topic should follow it.
4. **Consistency.** The spoken answer, takeaways and self-check say the same things as the answer. A self-check option that is now wrong after a fix is fixed too.
5. **Report.** Say per answer what you fixed and what you added, with the source for any corrected fact.

## Which sections each round needs

| Round | Sections to include |
| --- | --- |
| System Design, ML System Design, Security Design, Threat Modeling, LLD, Decomposition | All eleven |
| Coding | All except The spoken answer (use a short "How to explain it" subsection in The answer instead) |
| Incident Response, Troubleshooting | All eleven |
| CS Fundamentals, Linux & Networking, Cloud, Kubernetes, Observability, CI/CD & IaC, Security, AI / LLM | All except Try it yourself when the question is a short definition |
| Behavioral, HR, Customer Scenario | Ask, Try it yourself, Approach, Answer, Spoken answer, Follow-ups, Mistakes, Key takeaways (no diagram, no self-check unless it tests judgement) |

## Score before you push

Every model fills this in before every push, after `audit` passes. Score each line 0 (missing or wrong), 1 (there but thin) or 2 (complete and checked). **Push only at 20 out of 20.** Anything below goes back to the step named, then the whole sheet is scored again.

| # | Check | Back to |
| --- | --- | --- |
| 1 | Every number, default, limit, version and named behaviour has a primary source you opened (`audit` lists them) | Step 3 |
| 2 | Nothing is from memory alone: no invented benchmark, quote, incident, CVE or ATT&CK id | Step 3 |
| 3 | The answer covers the coverage list for its round ("Accuracy and coverage review") | Step 2 |
| 4 | Every line of the round's edge-case list is covered or explained | Step 5 |
| 5 | Each section does its own job, opens with its point, and agrees with the others (spoken answer, takeaways, self-check, follow-ups) | Step 4 |
| 6 | Specific to this question: no sentence would fit any other question; no filler | Step 4 |
| 7 | At least two real trade-offs, each with what it gives and costs | Step 2 |
| 8 | Self-check questions test applying, edge cases or trade-offs; each has one right option and plausible wrong ones with a Why | Step 4 |
| 9 | Diagrams (where the round needs them) rendered, looked at, no overlaps, every edge labelled | Step 6 |
| 10 | Readable on a phone, plain English, no em-dashes, the bank's exact wording for the question and related questions (`audit` passes) | Step 7 |

## Before you push

1. `node scripts/question-bank.cjs answers --from <folder>` passes (it checks ids, sections, follow-ups, self-check format and diagrams), and `node scripts/question-bank.cjs audit <id> --from <folder>` has no FAIL, with every warning fixed or explained.
2. `node scripts/qb-preview.cjs <answer.md>` renders every diagram without overlaps.
3. `node scripts/question-bank.cjs preview <id> --site html` (after a site build) writes a page you can open in a browser to see the answer exactly as the site draws it, in light and dark.
4. Read the whole answer once more for: invented numbers, generic sentences, em-dashes, wrong related-question wording, a self-check question that only tests memory.
5. The score sheet above is 20 out of 20, and the accuracy and coverage review above is done, and any claim you could not check is dropped or listed as unchecked. Never skip it to save tokens or time, whatever model you are; QUESTION-BANK.md "Quality safeguards" lists the shortcuts that are not allowed.
