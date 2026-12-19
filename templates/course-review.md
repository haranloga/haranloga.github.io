---
title: Course name
shelf: Offensive Security
tags: tag-one, tag-two
status: done
summary: One or two sentences on what the course covers, shown on the library card.
source: https://www.notion.so/notion-page-link
date: YYYY-MM-DD
---
<!--
Course review template. Copy it to private/<course>.md (git-ignored), fill it in,
then lock it:

  node scripts/protect.cjs private/<course>.md --slug <course> --title "Course review" --password-file private/courses.password.txt

Every review shares that password, so one unlock (30 days if ticked) opens them all.
The front matter above (encrypted with the page) lists it in the library at /locked/.

Check it before locking (the notes standard):

  node scripts/check-notes.cjs private/<course>.md   (every FAIL fixed, every warning fixed or explained)

How it is laid out:
- The mind map on top is the whole course at a glance: short labels and
  inline `code` only. Each branch links to its section below: [Label](#label).
  The #label is the section heading in lowercase, spaces as hyphens.
- The sections hold the detail: code blocks, screenshots, explanations. Short
  paragraphs (under 120 words), lists for steps, a table to compare.
- A picture wherever it explains faster than words: a ```diagram block (flows,
  architecture, attack paths), a table or a screenshot, with a sentence above it.
- Every shell command has a # comment; every other code block a sentence above it.
- Revise questions, commands, code, tables and bold terms become flashcards:
  write them as templates/flashcards.md says.
- Images: put them in private/<course>-images/ and link them normally,
  ![what it shows](<course>-images/shot.png). They are embedded and encrypted.
Map rules: # headings set the level, bullets nest by indent,
add <!-- fold --> to a line to start that branch closed, - [ ] / - [x] for to-dos.
-->

# Course name

Finished YYYY-MM-DD. One sentence on what the course covers.

```markmap
# Course name
## [Module 1: topic](#module-1-topic)
### Key idea
- What it is, in one line
- `command --flag`: what it does
## [Module 2: topic](#module-2-topic)
- Point
  - Sub-point
## Weak spots <!-- fold -->
- [ ] Practise this again
- [x] Understood this
```

## Module 1: topic

What it is and why it matters, in two or three sentences.

The diagram shows the steps in the order they happen.

```diagram
title The steps of module 1
node a 1,1 "First step" icon=user
node b 2,1 "Second step" icon=app
node c 3,1 "Result" icon=check
edge a -> b
edge b -> c
```

```bash
# What this command does, in one line
command --flag target
```

![What the screenshot shows](course-images/screenshot.png)

## Module 2: topic

Detail, examples, gotchas.

## Key commands

| Command | What it does |
|---|---|
| `command --flag` | One line |

## Gotchas

- Something that tripped me up, and the fix.

## Key points

- Three to five lines worth remembering from the whole course.

## Revise

<!-- Advanced cards only: apply the idea to a new case, an edge case, a trade-off, complexity, or "what breaks if...". No plain "What is X?". -->

<details>
<summary>What breaks if ... and why?</summary>

The answer, in one or two sentences.

</details>

<details>
<summary>When would you pick A over B, and what does it cost?</summary>

The answer.

</details>
