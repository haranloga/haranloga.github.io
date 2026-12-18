# haranloga.github.io

A static blog built with **blargh** (EJS-style templates and Markdown) and published to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`.

This public file holds only the safety rules and the basics. The full working guides are private:

- **On the owner's computer:** `CLAUDE.local.md` in this folder (not tracked, read automatically by Claude Code) and the other guides next to it, also not tracked.
- **Anywhere else (a cloud session, a new clone):** the `blog-guides/` folder of the owner's private notes repo (the one `scripts/question-bank.cjs` fetches from). Copy its files into this checkout's root (CLAUDE.md as `CLAUDE.local.md`), and never commit them here. If you can't reach that repo, say so and ask the owner; don't guess.

When a code comment points at a guide by file name, that guide is one of the private ones.

## Security rules (read first, never break, never bypass)

This repository is public and the site is live. The owner's privacy comes before every other task. `node scripts/vault.cjs guard` enforces these rules in the git hooks and in the deploy, so breaking one stops the commit or the deploy. Fix the cause; never bypass a check (no `--no-verify`, no editing a guard to let something through, no deleting `vault/terms.bin`), and never weaken one without the owner asking in chat.

1. **Never make anything private public**: no password, API key, token, private key (other than a HackTheBox lab machine's key inside its write-up), `.env`, nothing from `private/`, no `private/vault.key`, no git bundle. Never print, log, paste or send one either.
2. **Never name what is locked**: not a course, book, chapter or question of `/locked/` in a tracked file, a commit message, a branch name or a PR. Write "a book" or "a chapter".
3. **Never publish the owner's personal details**: email, phone, address, job or background, what they study, usernames and paths from their computer. Never put the private guides back into this repository.
4. **Commit only as the GitHub no-reply address**: `23475900+haranloga@users.noreply.github.com`.
5. **Keep `/locked/` out of search engines**: `noindex` on every locked page, none in `sitemap.xml`, `rss.xml` or `llms.txt`, nothing public links into it. Keep the strict content security policy and `no-referrer` on locked pages.
6. **Never weaken the encryption**: AES-256-GCM with PBKDF2-SHA256 at 1,000,000 rounds or more, keys non-extractable in the browser, never stored raw. Never add a way in that skips the password.
7. **Never rewrite or force-push `main`, delete the backup, or push an old branch** made before 2026-12-18.
8. **When unsure, stop and ask the owner.** Publishing can't be undone: search engines, caches and clones keep what was public.
9. **Every session's first step**, before any edit:
   ```bash
   git config core.hooksPath .githooks   # turn on the guard for every commit
   git config user.email 23475900+haranloga@users.noreply.github.com   # commit as the no-reply address
   git pull   # start from the latest main
   ```
   A session without `private/vault.key` works on the app, posts, scripts and tests, never on locked books, and never asks for the key or the password.
10. **Keep every enforcing layer**: the `pre-commit`, `commit-msg` and `pre-push` hooks in `.githooks`, GitHub secret scanning, push protection and the "Protect main" ruleset, and the `vault.cjs guard --head` step in `check.yml` and `deploy.yml`.
11. **Before every commit, push or merge: a must for every session and tool** (local, cloud, a new model, an agent merging a pull request). Run these and read the result:
   ```bash
   git config core.hooksPath   # must print .githooks; if it doesn't, do step 9 first
   node scripts/vault.cjs guard   # what would be published holds nothing private (src/vendor/ included)
   git diff --cached   # read every staged line yourself before committing
   ```
   In the diff, look for anything rules 1 to 3 forbid, plus any "how it works" note about the owner or the locked pages (Lessons learned 1). With the vault key, the guard also checks hidden names and private terms. Without it (a cloud session), the guard checks only files, tokens and the author, so the diff review is what protects the owner: leave any change to personal or locked content for the owner's computer. A session without the key pushes a branch and opens a pull request (`check.yml` runs the guard with the key there), never straight to `main`. If any check fails, stop, fix the cause and tell the owner. Never push, merge or bypass while a check fails.

No em-dashes in anything you write.

## Lessons learned (never repeat these)

Each of these happened once and had to be cleaned up, including a history rewrite. Don't make the owner go through it again.

1. **Private guides stay private.** Detailed guides once sat in this public repo and described the owner and the locked pages. They now live outside git. Never add a guide, a "how it works" document, a study plan or notes about the owner to this repo. The guard refuses the known guide file names; treat any new document of that kind the same way. Write such details in `CLAUDE.local.md` (and its copy in the private notes repo), never here. When you add or change a feature or workflow, update the private guides before you finish (their "Keeping the guides up to date" section says how); public files get only the plain basics.
2. **Examples are neutral.** Code comments, test data, sample text and commit messages use made-up or far-away examples (Lyon, Perth, London), never the owner's own town, the languages they learn, their job, school or what they study. A test about place search must not use the owner's real places. Private terms are in `vault/terms.bin` and the guard refuses them; if you find a new personal detail, add it with `node scripts/vault.cjs terms-add` instead of writing it anywhere.
3. **Public code is read by everyone.** Everything in `src/` (except the encrypted pages) is served on the live site, comments included. Describe what code does, never whose it is or why the owner needs it.
4. **History rewrites are the owner's call only.** A force push to `main` happens only when the owner says so plainly in chat for that one push. The owner turns off the "Protect main" ruleset themselves (never change it for them). Then, in this order:
   1. Back up: `git bundle create private/history-backup-<date>.bundle origin/main` (and every other branch); never push a bundle.
   2. Build one new commit with the same files: `git commit-tree origin/main^{tree}` as the no-reply author and committer.
   3. Check it by hand with every push check: `echo "refs/heads/x <new sha> refs/heads/check-only 0000000000000000000000000000000000000000" | node scripts/vault.cjs guard-push` must say clean.
   4. Push once with `--no-verify --force-with-lease=main:<old sha>`, skipping only the force-push refusal. Delete any other branch on GitHub that holds the old history.
   5. Ask the owner to turn "Protect main" back on, and check that `gh api repos/<repo>/rulesets` says `active`.
   6. When every running deploy has finished, delete the logs GitHub keeps of the old history (every good deploy also does this by itself in its last step, "Delete older run logs and deployment records", keeping only its own run and record; do it by hand when no deploy runs, for example after a change to root *.md only): every finished workflow run (`gh api -X DELETE repos/<repo>/actions/runs/<id>`) and every deployment record except the newest (set it `inactive` through `deployments/<id>/statuses`, then `DELETE deployments/<id>`).
   7. Check the live site: the pages load, `/locked/` pages have `noindex` and the strict policy, and nothing private shows.
   8. Every other clone must `git fetch` and `git reset --hard origin/main` before it pushes; old sessions are archived.
5. **Ask before anything that can't be undone.** If a change might reveal something about the owner, stop and ask. A push is public the moment it lands.

## Password-protected pages

`/locked/` pages are encrypted before they are committed; only ciphertext is in git. Never commit anything from `private/` and never print or read out a password.

### The vault

`scripts/vault.cjs` keeps the folder names of the locked library out of git in an encrypted `vault/`. Never write those names into a tracked file or a commit message.

## Basics

```bash
# Build the site into html/ (git-ignored), with the blargh version pinned in deploy.yml
blargh --in src --out html
```

Pushing to `main` deploys. `check.yml` checks other branches; `e2e.yml` runs the browser tests in `tests/e2e/`.
