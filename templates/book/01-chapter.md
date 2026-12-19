---
summary: One line under the chapter title in the chapter list
---
<!--
Chapter template: the notes standard. Check it before locking:

  node scripts/check-notes.cjs private/<book>      (every FAIL fixed, every warning fixed or explained)

The order, every chapter:
  1. # Title, then the mind map: the chapter at a glance, each branch linked to its section.
  2. One ## section per idea, each opening with what it is and why it matters, then the detail.
     Short paragraphs (under 120 words), lists for steps, a table to compare, bold for the one key term.
  3. A picture wherever it explains faster than words: a ```diagram (flows, architecture, attack paths),
     a table, a screenshot with alt text, or a playground figure. One idea per picture, a sentence above it.
  4. Code: every fence names its language. Every shell command has a # comment (it feeds the cheat sheet
     and the command cards); every other block has a sentence above it saying what it does.
  5. ## Key points: three to five lines worth remembering.
  6. ## Revise: eight or more advanced questions (applying the idea, an edge case, a trade-off, what breaks),
     written as templates/flashcards.md says.
-->
# Chapter title

```markmap
# Chapter title
## [Section one](#section-one)
- Key idea in a few words
- `command --flag`
## [Section two](#section-two)
- [ ] Practise this again
```

## Section one

What it is and why it matters, in two or three sentences. Put the **key term** in bold once, where it is
explained. Link other notes like [Kerberoasting](/locked/other-book/03-kerberos/#kerberoasting).

The diagram shows how a request moves through the parts, in the order things happen.

```diagram
title How a request moves through the parts
node client 1,1 "Client" icon=user
node api 2,1 "API" icon=api sub="checks the request"
node store 3,1 "Store" icon=db
edge client -> api "request"
edge api -> store "read"
```

```bash
# What this command does, in one line
command --flag target
```

## Section two

Detail, examples, gotchas. A table compares two or more things side by side:

| Choice | Good for | Costs |
| --- | --- | --- |
| Option A | One line | One line |
| Option B | One line | One line |

The function below shows the idea in code.

```python
def example(items):
    return sorted(items)
```

## Key points

- The one thing to remember from section one.
- The one thing to remember from section two.
- The trap people fall into, and how to avoid it.

## Revise

<details>
<summary>A hard question: an edge case, a trade-off or "what breaks if..."</summary>

The answer.
</details>
