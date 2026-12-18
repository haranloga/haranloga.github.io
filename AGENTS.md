# Instructions for AI agents

Any AI model or coding agent working in this repository (Codex, Gemini, Copilot, Cursor, Claude or another) follows [CLAUDE.md](CLAUDE.md): its security rules first, then the private guides it points to.

Rules that apply everywhere: never commit anything from `private/`, never print or ask for a password, token or `.env` value, never name what is locked, never publish the owner's personal details, and never use em-dashes in text you write.

Before every commit, push or merge, run the checks in CLAUDE.md security rule 11 (`node scripts/vault.cjs guard` and a read of the staged diff). If one fails, stop and tell the owner; never bypass it. When you add or change a feature, document it only in the private guides, never in this repository.
