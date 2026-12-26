# haranloga.github.io

A static blog built with **blargh** (EJS-style templates and Markdown) and published to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`. It holds the blog and nothing else.

## Security rules (read first, never break, never bypass)

This repository is public and the site is live. `node scripts/guard.cjs` enforces these rules in the git hooks and in the workflows, so breaking one stops the commit or the deploy. Fix the cause; never bypass a check (no `--no-verify`, no loosening the guard to let something through) without the owner asking in chat.

1. **Never make anything private public**: no password, API key, token, private key (other than a HackTheBox lab machine's key inside its write-up), `.env` or git bundle. Never print, log, paste or send one either.
2. **Only the blog lives here.** `scripts/guard.cjs` lists the folders this repository may hold. Never add another project, private notes, a study plan or a working guide, and never mention one in a file, a commit message, a branch name or a pull request.
3. **Never publish the owner's personal details** beyond what the About page already says: no email, phone, address, usernames or paths from their computer.
4. **Commit only as the GitHub no-reply address**: `23475900+haranloga@users.noreply.github.com`.
5. **Never rewrite or force-push `main`.**
6. **When unsure, stop and ask the owner.** Publishing can't be undone: search engines, caches and clones keep what was public.
7. **Every session's first step**, before any edit:
   ```bash
   git config core.hooksPath .githooks   # turn on the guard for every commit
   git config user.email 23475900+haranloga@users.noreply.github.com   # commit as the no-reply address
   git pull   # start from the latest main
   ```
8. **Before every commit and push**, read every staged line yourself (`git diff --cached`).

No em-dashes in anything you write.

## Basics

```bash
npm ci --prefix tools/blargh --ignore-scripts   # blargh at the version deploy.yml pins
tools/blargh/node_modules/.bin/blargh --in src --out html
```

- `src/posts/<date>-<slug>/`: one folder per post (`meta.json` and `index.md`).
- `src/_partials/`: shared templates. `src/_css/`: styles, joined by `src/site.css`. `src/site.js`: the site's script.
- `node scripts/new-tldr.cjs` starts a weekly TL;DR, `node scripts/add-image-sizes.cjs` adds image sizes, `python scripts/optimize-images.py` shrinks pictures.
- Pushing to `main` deploys. `check.yml` checks other branches and pull requests.
