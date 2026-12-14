# Instructions for AI agents

Any AI model or coding agent working in this repository (Codex, Gemini, Copilot, Cursor, Claude or another) follows the same instructions:

- **[CLAUDE.md](CLAUDE.md)**: how the site is built and deployed, and the rules for everything in it (writing posts, locked pages, the study tools). Despite its name it is for every agent.
- **[QUESTION-BANK.md](QUESTION-BANK.md)**: the interview question bank at `/locked/questions/`. Read its "The owner's requirements" (what the owner asked for, kept here so it outlives any chat) and "Start here" before writing a full answer for a question link or id (`/locked/questions/#q=<id>`), updating the bank, or adding a question from a real interview. Answers live in the private repo `haranloga/meganotes`, and GitHub locks and publishes the page by itself (workflow "Lock question bank"), so the owner never runs commands and you never need the password.
- **[ANSWER-GUIDE.md](ANSWER-GUIDE.md)**: how to write a high-quality full answer, section by section, with good and weak examples and a checklist for each. Read it before writing or improving any answer in the question bank, and start from `templates/question-bank-answer.md`. Reuse the icon library, logos, page design and preview commands that exist (QUESTION-BANK.md, "Reuse, don't rebuild"); never make them again.
- **[WRITING-GUIDE.md](WRITING-GUIDE.md)** and **[TLDR-GUIDE.md](TLDR-GUIDE.md)**: writing blog posts and weekly TL;DRs.

Rules that apply everywhere: never commit anything from `private/`, never print or ask for a password, token or `.env` value, and never use em-dashes in text you write.
