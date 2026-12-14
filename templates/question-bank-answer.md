---
id: 0000000000
round: System Design
question: The question exactly as the bank words it (node scripts/question-bank.cjs find "<words>").
level: Mid to senior backend engineer
time: 45 minutes
updated: 2026-01-01
---

## How the interviewer asks it

> "The scenario as it is said in the room, with users, scale, latency and the constraint that matters."

Other ways you'll hear it:

- "Another phrasing."
- "A third phrasing."

What they are really checking:

- The first skill this tests.
- The second skill.
- The third skill.

## Try it yourself

Give yourself 10 minutes and a blank page before you read on. Sketch the answer the way you would in the room, then compare.

- [ ] The numbers you would pin down first, and the question that gets each one.
- [ ] The main path, drawn end to end.
- [ ] The one hard decision, made and justified.
- [ ] What happens when the critical part fails.
- [ ] The metric you would show the business.

> [!tip]
> A nudge for someone who is stuck, not the answer.

## How to approach it

| Minutes | Step | What you say |
| --- | --- | --- |
| 0 to 5 | Requirements | "Before I draw anything: ..." |
| 5 to 10 | Estimates | "Roughly ... requests a second, so ..." |
| 10 to 25 | High-level design | "There are two parts: ..." |
| 25 to 40 | The hard part | "The tricky bit is ..." |
| 40 to 45 | Failure and wrap-up | "If ... goes down, ..." |

> [!tip]
> The opening line: "..."

## The answer

### 1. Requirements

What it must do, and the numbers it must meet.

### 2. Estimates

Show the arithmetic.

### 3. High-level design

```diagram
style icons
title The whole system: the fast path and the slow path
grid 230 140
node users 0,1 "Users" icon=users sub="what they do"
node lb 1,1 "Load balancer" icon=lb
node api 2,1 "API service" icon=servers sub="stateless"
node cache 3,0.4 "Cache" icon=cache sub="hot reads"
node db 3,1.6 "Database" icon=db sub="source of truth"
node q 2,2.6 "Queue" icon=queue sub="async work"
node work 3,2.6 "Workers" icon=worker
node store 4,2.6 "Object storage" icon=storage
group indigo "Request path" lb api cache db
edge users -> lb "request"
edge lb -> api
edge api <-> cache "read"
edge api <-> db "write"
edge api ~> q "job"
edge q ~> work
edge work ~> store "results"
```

### 4. The hard part in depth

Tables for options:

| Option | Good at | Bad at | Choose it when |
| --- | --- | --- | --- |
| A | ... | ... | ... |
| B | ... | ... | ... |

> [!warn]
> The trap most people fall into here.

### 5. Failures and monitoring

### 6. What I'd build first

## The spoken answer

Three to five short paragraphs, in the first person, that take two to three minutes to say.

## Follow-up questions

### The most likely follow-up?

A short, exact answer.

### A harder follow-up?

A short, exact answer.

## Related questions

- A related question, word for word from the bank

## Cross-cutting points that score extra

- A concrete point that shows real experience.

## Mistakes to avoid saying

- "The mistake": why it is wrong, or what to say instead.

## Key takeaways

1. **The first idea.** One sentence.
2. **The second idea.** One sentence.
3. **The third idea.** One sentence.
4. **The fourth idea.** One sentence.

## Self-check

### A short scenario that applies the idea to a new case. What do you do?

- [ ] A tempting wrong option.
- [x] The right option.
- [ ] Another tempting wrong option.

Why: Why the right option is right, and why each other one is wrong.
