# Writing Guide

How to write a post for this blog. It covers every part, from the folder name to the push. Every new post (article, HackTheBox writeup, project, note or series part) follows it, so the site stays consistent.

CLAUDE.md has the technical reference (templates, build, partials). This file is the how-to.

---

## 1. Checklist

Copy this list and tick it off for every post.

- [ ] Picked the post type (section 2)
- [ ] Folder `src/posts/YYYY-MM-DD-short-slug/` with today's date
- [ ] `meta.json` complete: title, date, description, category, tags, published, reading_time (section 4)
- [ ] `index.md` starts and ends with the standard template lines (section 5)
- [ ] Body follows the structure for its type (section 6)
- [ ] Style rules: no em-dashes, short sentences, plain words (section 7)
- [ ] Every code block has a language, terminal blocks have a prompt (section 8)
- [ ] Cover is optimised, every image has alt text, width, height and `loading="lazy"` (section 9)
- [ ] No secrets, real keys, personal data or live targets anywhere (section 11)
- [ ] `node scripts/check-code-blocks.cjs` passes, and the page looks right at `http://localhost:8080` (section 12)
- [ ] Committed (the pre-commit hook runs the checks) and pushed

---

## 2. Pick the post type

| Type | When | What's different |
|---|---|---|
| **Article** | A full topic: research, a technique, a how-to | The default. Cover image, 5 to 15 min read |
| **HackTheBox writeup** | A retired HTB machine | Category `CTF Writeups`, plus `htb`, `tldr`, `attack` in meta.json and a Detection and mitigation section |
| **Project** | Something you built | Add the `"project"` tag, so it's also on the Projects page |
| **Note** | One technique, command or fix, 1 to 3 min | `"type": "note"`, usually no cover, safe header line (section 5) |
| **Series part** | One part of a multi-post topic | `"series": "Same Name"` on every part |

A post can be more than one of these: a project can be part of a series, for example.

---

## 3. Folder and slug

```text
src/posts/2026-12-05-htb-example/
├── index.md       the post
├── meta.json      its metadata
└── media/         cover and images
```

- Date first, then a short slug of 2 to 5 lowercase words joined by hyphens: `2026-12-05-ssrf-imds-bypass`.
- HTB writeups: `YYYY-MM-DD-htb-<machine>`.
- Use today's date (`date +%Y-%m-%d`). The folder date and `meta.json` `date` must match.
- The slug becomes the URL (`/posts/<folder>/`), so don't rename a folder once it's published.

---

## 4. meta.json

### Every post

```json
{
    "title": "SSRF to the Metadata Service: Three Filter Bypasses",
    "date": "2026-12-05",
    "image": "media/cover.png",
    "caption": "What the cover shows, in one sentence.",
    "description": "One or two sentences that say what the reader learns. Shown in search results, link previews, the RSS feed and the post list.",
    "category": "Application Security",
    "tags": ["SSRF", "AWS", "Python"],
    "reading_time": 8,
    "published": true
}
```

| Field | Rules |
|---|---|
| `title` | Says what the post is about. Title Case, under about 70 characters. Plain text: HTML like `<b>` is rendered on the page. HTB writeups: `HTB: Machine` |
| `date` | `YYYY-MM-DD`, same as the folder |
| `image` | The cover, usually `media/cover.png`. Leave it out for notes |
| `caption` | One sentence describing the cover. Leave it out with no cover |
| `description` | **Always set it.** 1 to 3 sentences, about 150 to 300 characters. Plain text, no Markdown or HTML. Quotes and `&` are fine |
| `category` | Exactly one, from the list in `src/meta.json`: AI Security, Application Security, Cloud Security, DevSecOps & MLOps, Backend Engineering, Malware & Integrity, Machine Learning, CTF Writeups, Tech General (broader technology topics and explainers). Add a new one there only for a genuinely new subject |
| `tags` | 3 to 8 tools and techniques. Reuse existing tags (check the Topics page) before inventing new ones. Same spelling every time |
| `reading_time` | Minutes, about 200 words per minute, rounded |
| `published` | `false` makes it a draft: left out of every list, the RSS feed and the sitemap, and marked `noindex`. **It is still built, so once pushed it's online at its URL** (section 12) |

### Optional, any post

| Field | Effect |
|---|---|
| `"type": "note"` | Note badge, and the Notes filter on the Writing page |
| `"series": "Name"` | "Part N of M" box at the top, linking every published part, oldest first. It appears once 2 parts are published. The name must be spelled exactly the same on every part |
| `"updated": "YYYY-MM-DD"` | Shows "Updated <date>". Set it when you change a post meaningfully (not for typos). Must be later than `date` |
| `"tldr": [...]` | A TL;DR box at the top (a single string also works). Recommended for long posts. 3 to 5 short sentences, `` `code` `` allowed |
| `"attack": [...]` | MITRE ATT&CK table at the end (section 6.2) |
| `"disclaimer": true/false` | Forces the "education and authorized testing only" line on or off. By default it shows on security categories |
| `"listed": false` | Published and reachable by URL (and indexable), but left out of every list, Related posts, Older/Newer links, the RSS feed and the sitemap |

### HackTheBox writeups also need

```json
"htb": { "difficulty": "Hard", "os": "Linux", "released": "2026-06-20", "retired": "2026-11-14" },
"tldr": [
    "Step one of the chain, in one sentence.",
    "Step two.",
    "Step three, ending at root or Domain Admin."
],
"attack": [
    { "tactic": "Initial Access", "id": "T1190", "name": "Exploit Public-Facing Application", "how": "What you did, in a few words" }
]
```

- Difficulty: Easy, Medium, Hard or Insane. Dates in UTC as HTB lists them.
- Only write up **retired** machines.
- `attack`: one row per step, in the order they happened. Use the exact technique ID and name from attack.mitre.org (sub-technique like `T1003.006` when there is one).

---

## 5. index.md template

### Standard post (articles, writeups, projects)

```ejs
<%
	meta("../../meta.json")
	meta()
	const path = require('path');
	require(path.resolve(path.dirname(inputPath), "../../_partials/hljs-terminal.js"));
	url = url + "/posts/" + path.basename(path.dirname(outputPath)) + "/";
	const _allPosts = metas("../../posts").filter(p => p.meta.published && p.meta.listed !== false);
	_allPosts.sort((a, b) => b.meta.date.localeCompare(a.meta.date));
	const _mySlug = path.basename(path.dirname(outputPath));
	const _myIdx = _allPosts.findIndex(p => p.directory === _mySlug);
	const prevPost = _myIdx < _allPosts.length - 1 ? _allPosts[_myIdx + 1] : null;
	const nextPost = _myIdx > 0 ? _allPosts[_myIdx - 1] : null;
%>
<%= render("../../_partials/post-header.html", { title, image, url, description, caption, date, tags, reading_time }) %>

Intro paragraph...

## First section

...

<%= render("../../_partials/post-footer.html", { url, title, tags, prevPost, nextPost }) %>
```

Keep the `hljs-terminal.js` line even if the post has no terminal blocks yet. It costs nothing.

### Note (no cover)

Same top block, but the header and footer lines must not assume `image`, `caption`, `description` or `tags` exist:

```ejs
<%= render("../../_partials/post-header.html", { title, image: typeof image !== "undefined" ? image : null, url, description: typeof description !== "undefined" ? description : "", caption: typeof caption !== "undefined" ? caption : "", date, tags: typeof tags !== "undefined" ? tags : [], reading_time: typeof reading_time !== "undefined" ? reading_time : 0 }) %>
```

```ejs
<%= render("../../_partials/post-footer.html", { url, title, tags: typeof tags !== "undefined" ? tags : [], prevPost, nextPost }) %>
```

### Things the templates do for you

Don't add these by hand:

- Title, date, reading time, category, tags, cover, Box Info, series box and TL;DR at the top.
- "On this page" sidebar, built from your `##` and `###` headings. Never add `%%toc%%`.
- ATT&CK table, References list (every outside link in the post), share buttons, edit link, disclaimer, related posts and older/newer links at the bottom.
- Click-to-zoom on every image.

---

## 6. Body structure by type

Headings: `##` for sections and `###` for subsections. Never use `#` (the title is the h1). Headings are short and say what happens: "SSRF to the metadata service", not "Step 2".

### 6.1 Article

1. **Intro** (no heading): 2 to 4 sentences. The problem, why it matters, what the reader will get.
2. **Body sections**: one idea each, in the order the reader needs them. Show, then explain: code or output first, then what it means.
3. **What's missing / Limitations** (if relevant): be honest about gaps.
4. **Takeaways** or **Summary**: 3 to 5 bullets the reader can act on.

### 6.2 HackTheBox writeup

1. **Intro** (no heading): one paragraph with the whole chain in plain words.
2. `## Recon`: the scan and what stood out.
3. One `##` per stage of the chain, named after what happens: `## Foothold through X`, `## User: Y`, `## Root via Z`. Alternatives go in `###` subsections ("Method A", "Method B").
4. `## Detection and mitigation`: one bullet per step. Start each bullet with a bold one-line rule, then how a defender would detect it (event IDs, log sources, tools) and the fix.
5. `## Takeaways`: the root causes, 3 to 5 bullets.

Explain **why** each step works, not only the command. A reader should be able to apply it to a different box.

### 6.3 Project

1. **Intro**: what you built and the problem it solves.
2. **Design / architecture**: a diagram if possible.
3. **How each part works**: one section per component.
4. **Testing / results**: numbers, what got through and how you fixed it.
5. **What's missing**: honest limits.
6. **Code / full report**: link to the repo or embed the PDF (section 9.5).

### 6.4 Note

1. One sentence: the problem.
2. The command, code or fix.
3. One or two sentences: why it works, and when not to use it.

No headings needed.

### 6.5 Series part

Same structure as its type. Open with one sentence linking back to the previous part ("In part 1 we..."). The series box at the top handles navigation.

---

## 7. Style

- **Never use em-dashes (—).** Start a new sentence, or use a colon.
- Short sentences. One idea per sentence. Active voice: "The worker runs the job", not "The job is run by the worker".
- Plain words. Explain a term the first time you use it.
- First person is fine ("I tried X"). Don't pad: no "In this blog post we will explore".
- Numbers and names exact: versions, CVE IDs, event IDs, file paths.
- Command names, file names, functions, fields and flags go in `` `backticks` ``.
- Lists for parallel items, tables for comparisons, prose for reasoning.
- Each paragraph 1 to 4 sentences.

---

## 8. Code blocks

Every fenced block needs a language. `scripts/check-code-blocks.cjs` enforces this, and the commit fails without it.

| Content | Language |
|---|---|
| A terminal session (prompt, command, output) | `terminal` |
| Output only, no command | `text` |
| A source file or config | its own language: `python`, `powershell`, `bash`, `yaml`, `json`, `ini`, `sql` |

`terminal` blocks need at least one known prompt so the command is highlighted:

```text
❯ nmap -sCV 10.10.11.5
user@host:~$ id
bash-5.2# whoami
*Evil-WinRM* PS C:\Users\svc> whoami
PS C:\> Get-ADUser x
SQL> SELECT 1;
```

The full list is in CLAUDE.md. For a new prompt style, add it to `src/_partials/terminal-prompts.js`, never work around it.

- Trim long output. Keep the lines that matter and mark cuts with `[...]`.
- Replace your own IP with `10.10.14.x` style addresses, and keep the lab's own IPs and hostnames as they are.
- Highlight what to look at in the text right after the block, not with comments inside the output.

---

## 9. Images, covers, video and PDFs

### 9.1 Cover

- Save it as `media/cover.png` (or `.jpg`), at least 1200px wide and roughly 16:9.
- Run `python scripts/optimize-images.py`. It makes `cover.webp`, `cover-800.webp` (phones) and `cover-card.webp` (list cards). The original stays as the social preview image.
- Good covers for this blog: an attack-path diagram, an architecture diagram, or a screenshot of the thing working.

### 9.2 Images in the body

Always a `<figure>` with alt text, size and lazy loading:

```html
<figure>
<img width="1214" height="512" src="media/block-rates.png" alt="Bar chart of block rates per attack category, before and after the fix" loading="lazy">
<figcaption>Block rates per category. Encoding attacks went from 40% to 100% after the fix.</figcaption>
</figure>
```

- `alt` describes what's in the image for someone who can't see it. The caption says what to notice.
- Run `node scripts/add-image-sizes.cjs` to fill in `width` and `height` automatically.
- File names: lowercase-with-hyphens, describing the image.
- Crop screenshots to what matters, and blur or remove anything personal.

### 9.3 Diagrams

Prefer a diagram for any attack chain, architecture or data flow. Export as PNG (or SVG) into `media/`, with dark text on a light background or the reverse, readable when shrunk to 720px wide.

### 9.4 Video

The closing tag must be on its own line:

```html
<video src="media/demo.mp4" controls preload="none">
</video>
```

`preload="none"` is the video version of lazy loading: nothing downloads until the reader presses play. A short looping `.mp4` also works as a cover (`"image": "media/cover.mp4"`).

### 9.5 PDF (report, dissertation)

```ejs
<%= render("../../_partials/pdf-viewer.html", { src: "media/key-pages.bin", outputPath, filename: "Report-Name.pdf", note: "Key pages only: Report Name" }) %>
```

Only include the key pages, not the full document.

---

## 10. Links

- Link the source of every claim, tool or technique: docs, papers, CVEs, original research. All outside links end up in the References list automatically.
- Link text says where it goes: `[the AWS IMDSv2 docs](https://...)`, never "click here".
- Link your own earlier posts with absolute paths: `[the Garfield writeup](/posts/2026-11-12-htb-garfield/)`.
- Lab IPs, `*.htb` and `localhost` are left out of References automatically.

---

## 11. Safety and privacy

- **Never put real secrets in a post**: API keys, tokens, passwords, `.env` contents, private keys. Lab credentials from a retired HTB box are fine. Anything else: replace with `REDACTED` or a fake value like `AKIAEXAMPLE...`.
- No real company systems, client names or live targets. Only labs, your own systems, or public disclosed bugs.
- No personal data: your email, phone, home IP, other people's names from screenshots.
- Security posts get the "education and authorized testing only" line automatically.
- HTB: retired machines only.

---

## 12. Check, preview, publish

```bash
./dev.sh                                  # live preview at http://localhost:8080
node scripts/add-image-sizes.cjs          # fill in image sizes
node scripts/check-code-blocks.cjs        # code block and image rules
```

Look at the post in the browser in both light and dark themes and at phone width. Check that the cover, TL;DR, code highlighting, images and table of contents look right.

Then:

```bash
git add src/posts/2026-12-05-your-slug
git commit -m "Add post: Your Title"
git push
```

The pre-commit hook checks the code blocks, does a clean build and checks every internal link. Pushing to `main` deploys to https://haranloga.github.io in about two minutes.

To keep a post as a draft, set `"published": false`. Committing it locally is fine. **Pushing it puts it online** at its URL (hidden from lists and search engines, but anyone with the link can read it), so don't push a draft you aren't ready to share, and never one with secrets in it.

---

## 14. Weekly TL;DR

The TL;DR page (`/tldr/`, in the menu) has one post per week: what you read that week, grouped by topic, with the key points from each piece.

The full step-by-step process (choosing articles from the Blog Tracker, writing the bullets, checking and publishing) is in [TLDR-GUIDE.md](TLDR-GUIDE.md). This section is the reference.

### Start a week

```bash
node scripts/new-tldr.cjs              # this week
node scripts/new-tldr.cjs 2026-12-07   # the week containing that date
```

It creates `src/tldr/<Monday's date>/` with `meta.json` and an `index.md` template, unpublished. Add to it during the week.

### meta.json

```json
{
    "title": "Week of Dec 7, 2026",
    "tags": ["AI Security", "Cloud", "Kubernetes"],
    "published": false
}
```

- `title`: name the week after its theme ("Prompt injection everywhere"); the date range ("Nov 30 – Dec 6, 2026") is shown with it. Leave it out and the week is called "Week of <date>".
- `description`: optional. Leave it out unless one sentence really adds something; the items speak for themselves.
- `tags`: a list (or a single string), as many as the week covers, same spelling as the post tags. They show on the week and filter the TL;DR page (`/tldr/?tag=cloud`).
- Set `"published": true` when the week is done. The folder name must stay the Monday date: it gives the week its URL and its order.

### index.md

One `##` heading per topic, as many topics as the week had. Under each, one `###` linked heading per thing you read:

```markdown
## AI Security

### [Article title](https://example.com/article)
Source or author

- The main point, in one sentence.
- A second point worth remembering.
- Why it matters, or what I'll do with it.

### [A second article](https://example.com/second)
Source or author

- The main point.

## Cloud Security

### [Paper title](https://example.com/paper)
Authors, venue

- The main point.
```

- Write each item as `### [Title](https://link)`: the TL;DR page reads those headings to list each week's items under its topics. Links with parentheses (Wikipedia) and links to your own posts (`/posts/...`) work. A `###` heading without a link is listed as plain text.
- Items before the first `##` are listed without a topic. `##` and `###` lines inside code blocks are ignored.
- In headings, write `<` as `\<` (or put it in backticks): Markdown treats `<word>` as HTML and hides it.
- The line under each heading is the source, shown small and grey.
- 2 to 4 bullets per item, in your own words, saying what the writer is telling you ("Cloudflare's view is..."), not your own analysis on top. Don't paste paragraphs from the original.
- The TL;DR page shows each week's first 5 items as plain linked titles (no topics, no counts), then "+ N more". A link that appears twice is shown once.
- Topics are free text, but reuse the same names week to week (the blog categories are a good default: AI Security, Application Security, Cloud Security, DevSecOps & MLOps...).
- Code blocks follow the same rules as posts (section 8), and the same check runs on them.

### Before you publish

The pre-commit check refuses a published week (`"published": true`) that:

- has `meta.json` that isn't valid JSON (a broken one stops the whole site from building),
- isn't in a `YYYY-MM-DD` folder,
- still has text from the template (`example.com`, "Article title", the placeholder description or intro),
- isn't in a Monday folder (the check names the right one),
- has no `###` items, links an item to anything but `https://` or a `/site/path`, or links the same URL twice.

Unpublished weeks are left out of the TL;DR page and the sitemap and marked `noindex`, but like drafts they're online at their URL once pushed.

## 12b. After publishing: Start here and favourites

- **Start here** (`/start/`): a hand-picked list by theme, in `src/start/meta.json` under `sections`. When a new post is one of your best on its theme, add it there with a one-line `pitch` (what the reader gets, under about 20 words). A new theme is a new section with a `name` and `blurb`. Slugs that aren't published are skipped.
- **Favourites**: `"pinned": true` in a post's `meta.json` gives it a star in lists, and the homepage shows pinned posts in a "Start with these" block once they're no longer among the latest five. Keep it to your 3 to 5 best.
- **Cite this post** appears on every post automatically. Turn it off with `"cite": false` (for a short note, say).
- **llms.txt and Markdown copies** are automatic: every published post and week gets a plain Markdown copy at its URL + `index.md`, listed in `/llms.txt` for AI tools. Write the `description` well: it's the summary there too.

## 13. Updating a published post

- Fix typos freely, without changing anything else.
- For a real change (new section, corrected technique, new result): set `"updated": "YYYY-MM-DD"` in `meta.json`. If the change matters to readers, add a short line in the post saying what changed.
- Never change the folder name or `date`: that breaks the URL and the feed.

---

## 15. Password-protected pages

A page that is on the internet for anyone to open, but shows nothing until the right password is typed. The text is encrypted on your computer. The site only ever holds the encrypted version, and the visitor's browser decrypts it. Nothing is sent to any server.

1. Write the page as Markdown (or HTML) in `private/`, for example `private/client-notes.md`. The `private/` folder is git-ignored, so the readable version never reaches GitHub.
2. Encrypt it with a generated password (strongest):

```bash
node scripts/protect.cjs private/client-notes.md --slug client-notes --title "Private notes" --hint "Ask me for the password." --generate
```

   The password is saved to `private/client-notes.password.txt`. Copy it into a password manager, then delete that file.
   To choose your own instead, leave out `--generate` and type it twice when asked (in PowerShell or Windows Terminal). It must be 16+ characters, about 80+ bits, with no names or common words.
3. Rebuild, try it at `/locked/client-notes/`, then commit `src/locked/` and push.

How strong it is:

- AES-256-GCM, with the key made from the password by PBKDF2-SHA256 (1,000,000 rounds, random salt). A generated password is about 140 bits: guessing it is not possible in practice.
- The encrypted file is public, so anyone can try passwords offline with no limit. The password is the only thing protecting the page. Never reuse one.

What protects you from mistakes:

- The script refuses weak passwords, a source file inside `src/` or tracked by git, empty files, and images that are not inline. It decrypts the result once before writing it.
- `scripts/check-code-blocks.cjs` (rule 9) fails if a page in `src/locked/` is not a valid encrypted page, has readable text outside the encrypted part, or has extra files. It also fails if anything from `private/` is in git.
- The pre-commit hook refuses to commit files from `private/`.

Rules:

- The title, hint and URL are public. Keep them generic.
- Locked pages are `noindex` and left out of every list, the RSS feed, the sitemap and `llms.txt`.
- Images must be inline (`data:` URIs). A normal file in `media/` would be public.
- To change the content or password, run the command again with the same slug. Old versions stay in git history and still open with the old password, so a pushed password can't be taken back.
- Remembering: the "Keep unlocked" menu under the password offers "until I close this tab" (always the default: reloads and moving around the site do not ask again; closing the tab or the browser forgets it, even if the tab is reopened later, and never longer than 24 hours), "on this device for 7 days" or "for 30 days". After that the password is asked again, and a page left open past the end locks itself within a minute. Only the decryption key is stored, never the password, and it is stored in IndexedDB as a non-extractable key: the browser can use it to decrypt, but no script or extension can read it out or copy it to another device. Older raw keys from earlier versions are moved over and deleted automatically. Lock forgets it at once, in every tab. On a shared computer, keep "until I close this tab" and press Lock when done. Hover over Lock to see until when this device stays unlocked.
- Back up `private/` yourself. Git does not, on purpose.
- Rotating the password (for example every 30 days): `node scripts/rotate-password.cjs` makes a new random password, re-encrypts every page the old one opens (library, cheat sheet, notebooks, books and chapters; contents unchanged, pages under other passwords untouched), keeps the old password in `private/old-passwords/` and writes the new one to `private/courses.password.txt`. Nothing is printed. `--status` says when the next rotation is due, `--dry-run` checks without writing, `--password-file` picks another group. Then copy the new password into your password manager, share it with your readers, rebuild, test, commit `src/locked/` and push. Devices kept unlocked are asked for the new password on their next visit, and their highlights carry over once they unlock. Old versions stay in git history and still open with the old password, so rotation protects what you publish from then on.
- Groups: pages locked with the same password share one key, so unlocking one unlocks them all in that browser, and "Keep unlocked" for 7 or 30 days covers the whole group. Lock on any of them locks them all, in every open tab, and unlocking for 7 or 30 days in one tab opens the group in the others. If the browser blocks storage (some private modes), pages still unlock, they just ask again next time. `--generate` never replaces an existing password file. The script finds the group itself (it tries the password on the existing pages); `--separate` gives a page its own key. All course reviews use `private/courses.password.txt`, so one unlock opens every review.
- Locked pages are stricter than the rest of the site: no Google Analytics, no cookie banner and no prerendering on them, and a Content Security Policy that only allows this site's own scripts and connections (nothing on the page can send data to another site). They refuse to unlock inside a frame, refuse payloads with fewer than 1,000,000 PBKDF2 rounds, and send no referrer. `protect.cjs` marks them with `locked: true` for the header and footer.
- The pre-commit hook runs `scripts/check-secrets.cjs`: it refuses a commit that stages `.env`, a `*.password.txt`, `old-passwords/` or a test key, or whose added lines contain any password from `private/`, a key from `.env`, or something that looks like an API token or private key. Values are compared, never printed.
- Never put a password in a commit, a chat or a file inside the repo (except the git-ignored `private/`).

---

## 16. Mind maps and course reviews

A ```` ```markmap ```` block turns an outline into an interactive mind map. It works in normal posts and in password-protected pages, where the map is drawn only after unlocking.

```text
# Root topic
## [Branch](#branch)
### Sub-branch
- Leaf with **bold**, `code` and [a link](https://example.org)
  - Deeper leaf
## Closed branch <!-- fold -->
- Starts collapsed
- [ ] To practise
- [x] Done
```

- `#` headings set the level, bullets nest under the last heading by indent, and a plain line continues the node above it.
- Nodes hold short text, inline `code`, links and tiny images. Code blocks, screenshots and explanations go in sections below the map, and a node links to its section: `[Branch](#branch)` (the heading in lowercase, spaces as hyphens).
- Using it: drag to move, Ctrl/Cmd + scroll to zoom (a plain scroll still scrolls the page), click a dot to open or close a branch, and Fit, Expand all, Collapse, Full screen. On phones a swipe scrolls the page, a wide map scrolls sideways, and Full screen gives pinch and drag.
- Maps start fully open, sized to their content. Maps over 80 nodes start at three levels.
- d3 and markmap live in `src/vendor/markmap/` and load only on pages with a map. No outside server sees the visit.

### Course review workflow

1. Finish the course, share the Notion page with the "Video Notes Pipeline" integration, and send me the link.
2. I fetch it (`python scripts/notion-fetch.py <link> private/<course>-notion.md`), save its images to `private/<course>-images/`, and write the review in `private/<course>.md` from `templates/course-review.md`: a map on top, then one section per topic (code, screenshots), key commands, gotchas and revise questions.
3. Lock it: `node scripts/protect.cjs private/<course>.md --slug <course> --title "Course review" --password-file private/courses.password.txt`. Local images are embedded and encrypted with the page, and code gets the same highlighting as posts.
4. Preview at `/locked/<course>/`, then commit `src/locked/` and push.

On the unlocked page: copy buttons and collapsible long code as in posts, click-to-zoom images, # links on headings, "Show all answers" for revise questions, a Lock button at the top, and a `#section` link opens there after unlocking.

### Library dashboard (/locked/)

Every review is a notebook in the library at `/locked/`: one page, locked with the same password, that lists them all. It shows:

- Counts: notebooks, topics, revise questions, and how many are due for review (finished notebooks not opened for 14 days). Click "Due for review" to filter to them.
- Search across every notebook and topic, commands included. Press `/` or Ctrl+K, use the arrow keys, and Enter opens the topic at its section.
- Continue: the three notebooks opened most recently.
- Shelf chips, status (All, Active, Done, Review due), sort (updated, opened, title, progress), grid or list layout.
- Cards with the shelf colour, status, summary, tags (click to search), to-do progress from the map's `- [ ]` / `- [x]`, and a pin to keep a card first.

Pins, filters and "opened" times are kept in that browser only. Each notebook page gets a bar with "← Library", its shelf and status, and "Open in Notion".

A source becomes a notebook when it starts with front matter (all of it is encrypted with the page):

```text
---
title: Linux Privilege Escalation
shelf: Offensive Security
tags: linux, privesc
status: in-progress        (planned, in-progress, done or paused)
summary: One or two sentences for the card.
source: https://www.notion.so/...
date: 2026-12-08
---
```

Locking a notebook rebuilds the library. To remove one, delete `src/locked/<slug>/` and run `node scripts/protect.cjs --library --password-file private/courses.password.txt`. The library is read back from the encrypted pages, so nothing about it is stored in plain text.

### Knowledge graph

The library's third layout (the graph icon beside grid and list) is a knowledge graph in the style of Obsidian's graph view:

- Notebooks are large dots coloured by shelf, sized by how connected they are. Topics are small dots around them. Tags are hollow dots on dashed lines, so notebooks that share a tag pull together. Links between notebooks are solid accent lines.
- Hover (or tap) a dot to light up its neighbours. Click to select it: a card shows what it is with Open and Local graph. Local graph keeps only that node and everything within two steps. Show all goes back. Double-click opens the notebook or topic.
- Drag dots or the background, Ctrl + scroll to zoom (pinch on phones), Fit, Full screen. "Highlight in graph" rings matching dots, and Enter jumps to the first.
- Toggles for Topics, Tags and Shelves (shelf hubs). The shelf and status filters above apply to the graph too. Toggles are remembered in that browser.

Links between notebooks come from ordinary links in the source, in a section or in the map:

```text
See [Kerberoasting](/locked/ad-attacks/#kerberoasting) for the Windows side.
```

A link from inside a section joins the two topics; a link without `#section` joins the notebook. Links to pages outside the library are ignored.

### Books with chapters

A course or book with several parts is a book: a folder instead of a file.

```text
private/oscp-prep/book.md              front matter (as above) + a short overview
private/oscp-prep/01-introduction.md   one file per chapter, in name order
private/oscp-prep/02-recon.md          optional front matter: title, summary
```

Lock it with `node scripts/protect.cjs private/oscp-prep --slug oscp-prep --title "Course review" --password-file private/courses.password.txt`. Templates are in `templates/book/`.

- Book home `/locked/oscp-prep/`: shelf, status, Notion link, a progress ring, Continue reading, counts, the overview, a book map (each chapter and its sections, linked) and the chapter list with done/reading status.
- Chapter pages `/locked/oscp-prep/02-recon/`: breadcrumb, chapter list on the left (with ticks), "On this page" on the right, a reading progress line, Mark chapter done, previous/next (also the `[` and `]` keys). On phones a sticky chapter bar opens the list as a bottom sheet, with Prev/Next at the bottom.
- In the library a book is one card ("4 chapters", chapter progress), search finds chapters and their sections, and the graph shows book, chapters and topics.
- Done chapters and the last one opened are kept in that browser. Re-locking a book replaces it; a chapter file that was removed loses its page.
- Sections: a big course can group its chapters. Add `section: IAM` to a chapter's front matter and the book home shows one card per section (chapters, hours, progress). Click a card to open its chapters; it has its own **Flashcards** button for just that section. Chapters in the sidebar get the section name as a label. Books with no `section:` look as before. Keep chapter numbers unique across sections (`01-iam-...`, `27-net-...`), since chapters are ordered by file name.

### Install as an app

The library at `/locked/` can be installed like an app (a "Library" icon, full screen, shortcuts to the cheat sheet and exam mode). Chrome, Edge and Android: press **Install app** in the library or the install icon in the address bar. iPhone and iPad: open it in Safari, tap Share, then Add to Home Screen. Only `/locked/` pages are installable; posts are not. It is a normal web app, so you still unlock with the password, and progress is kept per device.

### Cheat sheet (/locked/cheatsheet/)

Built with the library (same password), every time the library is rebuilt. It collects every command from every notebook and chapter:

- `terminal` / `console` blocks: the lines that start with a prompt (`❯`, `$`, `PS>`, `user@host$`). Output lines are left out.
- `bash` / `sh` / `powershell` / `cmd` blocks: every command line; `\` line continuations are joined. Lines under a `# output:` comment are treated as output and left out.
- **Always explain a command.** Put a `# comment` on the line above it (or after it) saying what it does and what the important flags and arguments mean. The cheat sheet shows that comment under the command, and search finds words in it. A command with no comment is a gap in the notes: add one. Several comment lines above one command are joined.
- Other code blocks (python, yaml, sql, json policies...) appear under **Code blocks**. Each one shows the paragraph (or heading) written right above it as its explanation, so **always put one plain sentence above every code block saying what it is and why it matters** ("This policy lets the group read one bucket:"). A block with no sentence above it shows up bare in the cheat sheet.
- Rule of thumb for any notes you write or I write for you: commands get a `# comment`, other code blocks get a sentence above. Never leave code unexplained.

Commands are grouped by tool (the first word after `sudo`, `VAR=value` and the like), with search, a notebook filter, a copy button and a link back to the section each came from.

**Placeholders:** write targets as `<IP>`, `{IP}`, `${IP}` or `$IP` (also `RHOST`, `TARGET`, `LHOST`, `LPORT`, `DOMAIN`, `USER`). Fill them in once in the Placeholders box and every command shows and copies the real value. The values are kept for that tab only. `$USER` is left alone, since it is a real shell variable.

The slug `cheatsheet` is reserved.

### Exam mode

`/locked/cheatsheet/#exam=<slug>`, or the Exam mode button on a book, a notebook bar or the library. One screen with:

- A countdown timer (1 h, 4 h, 23 h 45, 24 h, +15 min). It keeps running across reloads and pages.
- The checklist: every `- [ ]` to-do in that notebook or book (in mind maps and lists), grouped by chapter or section, tickable. Ticks are kept in that browser; the source file stays as it is.
- That notebook's commands, with the same search and placeholders.

### Highlights and notes

On any notebook or chapter, select text and choose **Highlight** or **Add note**. Click a highlight to edit its note, copy it or remove it.

- Chapters list them under "My highlights" (right column, or the chapter sheet on phones); notebooks under the **Highlights** button in the bar; the book home gathers every chapter's.
- They are stored in that browser, encrypted with the page's key, so they can only be read while the page is unlocked. Locking with a new password makes old highlights unreadable.
- They are anchored to the quoted text, so they survive small edits. One whose text was changed or removed is shown faded in the list.

### Flashcards

Open **Flashcards** next to "Show all answers" (a page), on a book home (every chapter) or a section card. It is a spaced repetition engine (FSRS, the algorithm in modern Anki) with Study, Browse, Stats and Settings tabs.

Cards come from your notes, so write them well:

- **Revise** cards: every `<details>` question (`<summary>` is the question, the rest is the answer). These are the best cards; write 8 or more per chapter.
- **Command** cards: every shell command with a `# comment` (the comment is the answer). A command without a comment makes no card.
- **Code** cards: json, yaml, python and similar blocks with a sentence above (that sentence is the answer). Diagrams and pasted output are skipped.
- **Table** cards: each row (the first column is the question, the other columns are the answer). Keep a header row.
- **Fill in** cards: a sentence with one **bold term** (up to 25 per chapter). Click-through Demo, Lab and Task steps are skipped.
- Each card links back to its section: **Open in notes** (key `O`) saves the place, and a **Back to flashcards** button on the notes page returns to the same card. Cards you don't know are best learned by opening the notes, not guessing.
- Answer with four buttons: Again (10 minutes), Hard, Good, Easy; each shows its next interval. Keys: `Space` show, `1` to `4` rate, `O` notes, `S` suspend, `Z` undo.
- Daily limits (default 20 new, 200 reviews), target retention (80 to 95%), an exam date (no interval longer than half the time left) and card types are in Settings. Export and import progress as JSON (no note text in it) and export cards as an Anki text file.
- Only a card id (a hash of the question) and numbers are kept in the browser, never the text. Old progress from the 1, 3, 7, 16, 35 day boxes converts itself.
- Backticks in a summary (`` `sudo -l` ``) show as code on the card.

### Reading progress

- Each notebook and chapter remembers how far you scrolled. Opening it again takes you back there, with a "Start from the top" button.
- The book home and chapter list show **N min left** for chapters you started. The book map is coloured: done chapters green, the one you're reading pulsing, and ✎ with a count where you have highlights.
- **Reset reading progress** at the bottom of a book home clears its done chapters, last chapter and positions (highlights and flashcards stay).
- On phones, swipe left or right on a chapter for the next or previous one. Press `?` on any unlocked page for the keyboard shortcuts.

### Jump (Ctrl+K)

On any unlocked page, `Ctrl+K` (`⌘K` on a Mac) or the **Jump** button opens a palette: go to the library, the cheat sheet, exam mode, any notebook, book, chapter or section, a heading on this page, or Lock. It reads the library with the key already in memory, so it covers pages with the same password.

### Offline reading

Locked pages you open are kept on the device by a service worker (`src/sw.js`, scope `/locked/`), and open without a connection. **Save for offline** on a book (the book, its chapters, the library and the cheat sheet) or **Save all for offline** in the library saves everything ahead of time. An **Offline** label shows next to the title when there is no connection.

The saved copies are the encrypted pages: they still need the password (or a remembered key). Online, pages always come from the network first, so a re-locked page is picked up straight away.
