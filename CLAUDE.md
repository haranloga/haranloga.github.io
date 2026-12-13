# mariozechner.at - Personal Blog & Portfolio

A minimalist personal blog and portfolio website built with **blargh**, a custom static site generator using JavaScript/EJS templating.

## Project Structure

```
.
├── src/                    # Source files
│   ├── posts/             # Blog posts (YYYY-MM-DD-title format)
│   │   └── */             # Each post directory contains:
│   │       ├── index.md   # Post content in Markdown
│   │       ├── meta.json  # Post metadata
│   │       └── media/     # Images, videos, and other assets
│   ├── _css/              # Modular CSS files
│   ├── _icons/            # SVG icons
│   ├── _partials/         # Reusable HTML templates
│   ├── components.js      # Web components (theme toggle, color band)
│   ├── index.html         # Homepage template
│   └── style.css          # Main stylesheet (imports _css files)
├── html/                  # Generated output (git-ignored)
└── .github/workflows/deploy.yml  # Builds and deploys to GitHub Pages on push to main
```

## Common Tasks

**Writing a post: follow [WRITING-GUIDE.md](WRITING-GUIDE.md)** (post types, meta.json fields, template, structure per type, style, code blocks, images, safety, publishing). The notes below are the technical reference.

### Add a New Blog Post
1. Check today's date first: `date +%Y-%m-%d`
2. Create directory: `src/posts/YYYY-MM-DD-post-title/` (use short slugs)
3. Add `meta.json`:
   ```json
   {
       "title": "Post Title",
       "date": "YYYY-MM-DD",
       "image": "media/header.png",
       "caption": "Header image caption",
       "description": "SEO description",
       "category": "AI Security",
       "tags": ["LangGraph", "Python"],
       "published": true
   }
   ```
   - `category`: exactly one, from the `categories` list in `src/meta.json` (add a new entry there only for a genuinely new subject)
   - `tags`: tools and techniques, free-form. Add `"project"` to also list the post on the Projects page
   - After adding a PNG/JPG cover, run `python scripts/optimize-images.py` to generate `cover.webp`, the phone-size `cover-800.webp` and the square `cover-card.webp`. The templates serve those when present and fall back to the original (which stays as the social preview image).
4. Write content in `index.md`. Use the full template in WRITING-GUIDE.md section 5 (it adds the terminal highlighter and Older/Newer links); the minimal form is:
   ```ejs
   <%
   	meta("../../meta.json")
   	meta()
   	const path = require('path');
   	url = url + "/posts/" + path.basename(path.dirname(outputPath)) + "/";
   %>
   <%= render("../../_partials/post-header.html", { title, image, url }) %>

   Your post content here...

   <%= render("../../_partials/post-footer.html", { title, url }) %>
   ```
5. Add header image (png or jpg) to `media/` subdirectory

### Pull content from Notion
The Notion API key lives in `.env` at the repo root (`NOTION_API_KEY=...`). `.env` is git-ignored: never commit or print it.
- `python scripts/notion-fetch.py <page-url-or-id> [out.md]` dumps a page (recursively) as Markdown.
- `scripts/notion-upload.py` is the Markdown-to-Notion uploader from the notion notes maker project; `scripts/NOTION-PIPELINE.md` documents it.
- A page must be connected to the **Video Notes Pipeline** integration (page `...` menu → Connections), otherwise the API returns 404.

### Figures and videos
If you are asked to add an image with caption, use:

<figure>
<img src="...">
<figcaption></figcaption>
</figure>

If you are asked to add a video, you must put the closing tag on its own line:

<video src="...">
</video>

### Development Mode
```bash
# Run blargh with watch mode and local server
./dev.sh

# The site will be available at http://localhost:8080
# Changes to source files will automatically rebuild
# User can see live-updates in browser
```

### Build for Production
```bash
blargh --in src --out html
```

### Deploy to Production
Push to `main` on GitHub — `.github/workflows/deploy.yml` builds with `blargh` and deploys to GitHub Pages automatically. No manual deploy step.

`.github/workflows/check.yml` runs the same checks without deploying (scripts parse, no regex lookbehind, code blocks, blargh build at the pinned version, links) on every push to another branch and on pull requests, so a broken change shows up before it reaches `main`.

The deploy pins the blargh version (`@mariozechner/blargh@x.y.z` in `deploy.yml`). The pre-commit hook refuses to build with any other version, so install the same one locally; to upgrade, change the pin, `npm install -g` it, and check the built site. Do a clean build (empty `html/` first): blargh's incremental rebuild can drop `rss.xml` and `sitemap.xml`. GitHub Pages serves `src/404.html` for missing URLs, so its links must be absolute.

## Key Features

- **Templating**: EJS-style syntax with `<%= %>` for expressions and `<% %>` for logic
- **Markdown**: Full support with HTML, code highlighting, and KaTeX math
- **Media**: Lazy-loaded images and HTML5 video support
- **RSS**: Auto-generated feed at `/rss.xml`
- **Themes**: Dark/light mode toggle with localStorage persistence
- **Responsive**: Max width 720px for optimal readability

## Template Functions

- `meta()` - Include page metadata
- `render(path, data)` - Render partial templates
- `metas(path)` - Get metadata for posts
- `rss(path, channel, items)` - Generate RSS feed

## Styling
- Atom One Dark syntax highlighting
- Custom color palette in `_css/colors.css`
- Utility classes in `_css/utilities.css`

## Special Markdown Features

- Table of contents: the post page builds its own "On this page" sidebar from h2/h3. Do NOT add `<div class="toc">%%toc%%</div>`: it collides with the sidebar's `.toc` styling
- `<q-l href="..."></q-l>` - Styled external links
- Standard GitHub Flavored Markdown support

## HackTheBox Writeups

Add an `htb` object to the post's `meta.json` and the post header renders a Box Info card (difficulty, OS, released, retired) above the intro, via `_partials/htb-box.html`:

```json
"htb": { "difficulty": "Hard", "os": "Linux", "released": "2026-06-20", "retired": "2026-11-14" }
```

Dates are YYYY-MM-DD in UTC, as HackTheBox lists them. Difficulty is Easy, Medium, Hard or Insane, and each has its own colour.

Every HTB writeup also gets:

- `"tldr"`: 3 to 5 short strings, one per step of the attack chain. Rendered as a TL;DR box under Box Info.
- `"attack"`: the MITRE ATT&CK mapping, rendered as a table at the end of the post, with each ID linked to attack.mitre.org:
  ```json
  "attack": [{ "tactic": "Credential Access", "id": "T1003.006", "name": "DCSync", "how": "Replication rights granted as SYSTEM, then secretsdump" }]
  ```
- A `## Detection and mitigation` section in `index.md`, before `## Takeaways` (or at the end): how a defender would have caught or stopped each step, with event IDs and the fix.

## Post Extras (any post)

Optional `meta.json` fields, all read by `_partials/post-header.html` and `post-footer.html`:

- `"updated": "YYYY-MM-DD"`: shows "Updated <date>" next to the date, and sets `dateModified` and the sitemap `lastmod`. Set it when a post changes meaningfully.
- `"series": "Series Name"`: every published post with the same name is listed in a "Part N of M" box at the top, oldest first.
- `"type": "note"`: a short post (one technique, command or fix). It gets a Note badge, and the Writing page shows an Everything / Articles / Notes switch once any note exists. Notes usually have no cover, so their header line must not assume `image` or `caption` exist:
  ```ejs
  <%= render("../../_partials/post-header.html", { title, image: typeof image !== "undefined" ? image : null, url, description: typeof description !== "undefined" ? description : "", caption: typeof caption !== "undefined" ? caption : "", date, tags: typeof tags !== "undefined" ? tags : [], reading_time: typeof reading_time !== "undefined" ? reading_time : 0 }) %>
  ```
  and the footer line likewise passes `tags: typeof tags !== "undefined" ? tags : []`. Give every post a `description` anyway: the RSS feed falls back to the title without one.
- References are automatic: every outside link in the post body (not in code blocks, not lab IPs or `*.htb`) is listed in a collapsible References box at the end.
- Every post footer has Hacker News and Reddit share buttons and a "Suggest an edit on GitHub" link. Posts in a security category (CTF Writeups, AI Security, Application Security, Cloud Security, Malware & Integrity, DevSecOps & MLOps) also get an education-only disclaimer; `"disclaimer": true` or `false` overrides that.
- `tldr` (a string or an array), `attack` cells and the series name are HTML-escaped by `_partials/post-extras.js`, and `` `code` `` becomes `<code>`. `post-extras.js` also finds the References links with blargh's own marked parser.
- `updated` is ignored unless it is a valid `YYYY-MM-DD` later than `date`.
- Every image in a post body and every cover can be clicked (or focused and opened with Enter) to view it full size; the zoom uses the largest file in its srcset. Images inside a link are left alone.

In templates, don't put output inside a callback (`arr.forEach(x => { %>...<% })`): blargh compiles output to `await`, which fails inside a non-async function. Use a `for` loop.

Page and post titles use the Newsreader serif (`--font-serif`); everything else is Inter. `/` or Ctrl/Cmd+K opens search from any page.

## Start here, favourites, citations, llms.txt

- `/start/` is curated from `src/start/meta.json` `sections` ({ name, blurb, posts: [{ slug, pitch }] }); unpublished slugs are skipped. Linked from the homepage hero button and the footer.
- `"pinned": true` posts: star in lists, and a homepage "Start with these" block for pinned posts not already in the latest five.
- Every post ends with a "Cite this post" box (plain citation and BibTeX, from `post-extras.js` `citation`); `"cite": false` turns it off.
- `_partials/ai-files.js`: `write()` (called from `src/index.html`) writes `/llms.txt` and returns the homepage stats line (posts, weeks, words, since); `writePage()` (called from post and week footers) writes each page's Markdown copy to `<page>/index.md`, linked as `rel="alternate" type="text/markdown"`. In a partial, `outputPath` is the partial's own path, so pages are found from the site root.
- `data-copy-text="#id"` on a button copies that element's text (components.js).

## Weekly TL;DR

`/tldr/` (menu: TL;DR) lists one post per week from `src/tldr/YYYY-MM-DD/` (the Monday). Start one with `node scripts/new-tldr.cjs`. Each week has `meta.json` (title, description, tags, published) and `index.md` with `## Topic` sections and `### [Title](url)` items, rendered by `_partials/tldr-header.html` and `tldr-footer.html`. `src/tldr/index.html` reads those headings to list each week's topics and items, and reuses `listing-controls.html` for search and tag filtering. Weeks are in the sitemap, not the RSS feed. Details: WRITING-GUIDE.md section 14; how to write a week: TLDR-GUIDE.md.

In templates, never write `%>` inside a `<% %>` block, even in a comment or regex: it ends the block. Build it from pieces (`'%' + '>'`).

blargh runs every `.js`, `.css`, `.html` and `.md` file as a template, vendored ones included. A vendored file holding `<%` or `%>` fails to compile and the rest of `src/vendor/` is silently left out of the site (this once dropped CodeMirror, SQLite and markmap). `check-code-blocks.cjs` rule 10 refuses it; fix with `node scripts/vendor-unmark.cjs <file>` (needs acorn), which writes the `%` inside string literals as `\x25`.

## Code Blocks

In the browser, `codeColor` (top of `components.js`, `window.__codeColor`) colours what the build left plain: blocks with no or an unknown language (it guesses from the text; a `text`/`output` label is coloured only when it is plainly HTTP, JSON or XML), any block whose first line is an HTTP request or status line (whatever its label: start line, headers, then the body as its Content-Type says, chunked sizes, multipart boundaries, several messages in one block), Ask AI answers, notes, the cheat sheet and flashcards. It builds spans with textContent only and checks the text is unchanged; blocks over 200 KB, `terminal`, `markmap` and blocks already coloured by the build are left alone. Light-theme colours for code on the page colour are at the end of `elements.css`.

Every fenced code block needs a language, and `scripts/check-code-blocks.cjs` enforces the rules below. It runs before every deploy and every commit (`.githooks/pre-commit`; enable once per clone with `git config core.hooksPath .githooks`). Run it yourself after writing a post: `node scripts/check-code-blocks.cjs`.

- Terminal sessions (prompt, command, output): ```` ```terminal ````. The post must load the highlighter in its header: `require(path.resolve(path.dirname(inputPath), "../../_partials/hljs-terminal.js"));`
- Every `terminal` block needs at least one known prompt: `❯ `, `user@host:dir$ `, `bash-5.2# `, `*Evil-WinRM* PS ...> `, `PS C:\...> `, `C:\...> `, `SQL> `, `mysql> `, `smb: \> `, `ligolo-ng » `, `[Agent : ...] » `, `msf6 > `, `meterpreter > `
- A new prompt style: add it to `src/_partials/terminal-prompts.js` (shared by the highlighter and the check), never work around it
- Pure output with no command: ```` ```text ````
- Code and config files: their own language (`python`, `powershell`, `ini`, `yaml`), never `terminal`
- Multi-line commands work: trailing `\` or a PowerShell backtick, `python3 -c "` ... `"`, and `<<EOF` heredocs

## Writing Guidelines

- NEVER use em-dashes. Start a new sentence, or if you must, use a colon.
- Always add <img> and <video> with lazy loading
## Password-protected pages

`scripts/protect.cjs` encrypts a Markdown/HTML file from `private/` (git-ignored) into `src/locked/<slug>/` (AES-256-GCM, PBKDF2-SHA256 1,000,000 rounds; `--generate` makes a 140-bit password in `private/<slug>.password.txt`). The browser decrypts it in `components.js` (`[data-locked]`). Only ciphertext is committed. Guards: weak-password check, rule 9 in check-code-blocks.cjs, and the pre-commit hook blocks `private/`. See WRITING-GUIDE.md section 15. Never commit anything from `private/`, never print or read out a password. Remembered keys live in IndexedDB `locked-keys` (store `k`, keyed by salt) as non-extractable CryptoKeys: `{key, exp, days}` for 7/30 days, or `{key, exp: 24h, tabs:[token]}` for tab-only (valid only with the matching `sessionStorage["locked-tab:"+salt]`). Never store raw key bytes in localStorage/sessionStorage; old `locked-key:*` entries are migrated and deleted on load. Password rotation: `scripts/rotate-password.cjs` (re-encrypts the existing payloads in place with a new password and salt; old password to `private/old-passwords/`, date in `private/rotation.json`). On unlock, `rekeyHighlights` re-encrypts this notebook's `hl:` entries that only an older remembered key opens, and the device-only sealed values `ai-key-groq`, `ai-key` and `sync-cfg` (its `s` becomes the new salt). Sync opens a GitHub copy saved under an older password with a remembered older key (`olderKeys`, passed to `__studyUnlocked` as its third argument) and writes every file back under the new one (`sync-salt` records the salt of the last full run; a different salt means read every file once). If `show()` throws after a right password, the page says nothing about a wrong password and a remembered key is kept. Locked pages render header/footer with `locked: true`: CSP meta (script-src self + sha256 of the theme script, computed in header.html from its own file; connect-src self; form-action none), no-referrer, no GA/cookie banner. They do have their own speculation rules (prerender the next chapter, prefetch other `/locked/` pages), allowed by `'inline-speculation-rules'` in script-src; that keyword allows only speculation rules, never inline script. Keep the theme script on its own line as `<script>!function(){var d=document...` or the hash lookup fails the build. Never add inline scripts or third-party hosts to locked pages. "Until I close this tab" unlocks rely on the `locked-seen` heartbeat (30 s stale limit). Pre-commit runs `scripts/check-secrets.cjs`.

## Mind maps and course reviews

```markmap blocks become interactive mind maps (renderer in `src/components.js`: outline parser, safe inline Markdown, sized to content, page scroll never trapped; libraries vendored in `src/vendor/markmap/`, loaded only when a page has a map). Unlocked content gets the same `enhanceProse()` as posts (copy, long-code collapse, image zoom) plus heading ids. `protect.cjs` highlights code like blargh and embeds local images. Course review flow: Notion link -> `scripts/notion-fetch.py` -> `private/<course>.md` from `templates/course-review.md` -> `scripts/protect.cjs --password-file private/courses.password.txt` (shared password: the reviews form one group, one unlock opens all). Sources with front matter (title, shelf, tags, status, summary, source, date) are notebooks: protect.cjs embeds that as encrypted JSON and rebuilds the library dashboard `src/locked/index.html` (`/locked/`, same password) by decrypting the group's pages; `--library` rebuilds it alone. The dashboard UI is `window.__renderLibrary` in components.js. Its Graph layout (`makeGraph`, canvas + vendored d3-force) draws notebooks, topics, tags and cross-links (`links`, extracted by protect.cjs from `/locked/<slug>/#id` links). A folder input is a book (book.md + one file per chapter): book home at `/locked/<book>/` (`data-book`), one page per chapter at `/locked/<book>/<chapter>/` (`data-chapter`), UI in `window.__bookSetup`; templates in `templates/book/`. The library build also writes `/locked/cheatsheet/` (`data-cheatsheet`: commands from terminal/shell code blocks grouped by tool, each with the `# comment` above or after it as its explanation (`d`; always write one), other code blocks each with the paragraph or heading right above it as its explanation (`d`; always put a sentence above every code block), `- [ ]` to-dos; slug reserved), rendered by `window.__renderCheatsheet`, with exam mode at `#exam=<slug>`. Study tools in components.js: highlights and notes (`window.__highlights`, stored per page as `hl:<path>`, AES-GCM encrypted with the page key, which is why unlocked keys allow encrypt too), the Ctrl+K palette (`window.__openPalette`; decrypts `/locked/` with the in-memory key), and offline reading (`src/sw.js`, scope `/locked/`, network first; `window.__offlineSave`). Also: flashcards (`window.__flashcards`, `__cardsFrom` builds revise, command, code, table and fill-in cards; FSRS scheduling, 4 answers, daily limits, exam date, Browse/Stats/Settings, JSON backup, Anki export; progress in `cards:<slug>`, `cards-log:`, `cards-day:`, `fc-settings`, ids only; `fc-resume` + `.fc-chip` + `#fc=resume` bring you back from the notes via `__fcLaunch`; book decks decrypt each chapter via `window.__decryptPage`), reading positions (`read-pos`, `window.__readPos`, minutes left), the coloured book map (MutationObserver in the book home), swipe between chapters, the `?` shortcuts overlay, and the unlock progress ring (`locked-derive-ms`). Install as an app: `src/manifest.webmanifest` (scope `/locked/`) plus icons in `src/img/app-*.png`, linked from `header.html` only for `locked` pages; the library's Install app button uses `window.__installEvt`. See WRITING-GUIDE.md section 16.

## Local database (/locked/ only)

Highlights, reading progress, flashcard schedules, pins, exam timers and settings are kept in a SQLite database in the reader's browser (OPFS, `opfs-sahpool`, so GitHub Pages needs no special headers). Code: `LS` and the Data dialog in `src/components.js` ("Local database"), the worker in `src/vendor/sqlite/db-worker.js`, the engine in `src/vendor/sqlite/` (sqlite-wasm 3.55, public domain). Nothing leaves the device.

- `LS` replaces `localStorage` for the key families in its `DATA` regex. A new family of data must be added there, or it silently stays in localStorage. Device-only things (`fc-resume`, `offline-saved:`, theme, unlock records) stay in localStorage on purpose.
- One tab runs the worker (Web Locks), the others use it over BroadcastChannel and a tab takes over when it closes. A leader that the browser freezes (a background tab or the installed app on Android, `freeze` event) stops its worker and lets go of the lock, so another tab takes over; on `resume` it rejoins. A tab that cannot reach the leader keeps asking: after 8 s it says another tab or the app is not answering, after 30 s more it goes read-only (`volatile`), and once the notes can be reached again it reloads itself (`recover`, nothing typed meanwhile) or asks for a reload (something typed). `window.__reloadPage` is only a test hook. Writes go to memory at once, a `dbq:` journal in localStorage, then the database; `replay()` merges the journal and any older localStorage entries (newer wins) on the next start.
- If the database cannot start: a device that never used it falls back to plain localStorage. A device that did (`ldb-used`) keeps changes in memory only, so nothing is saved over the real data.
- **Schema changes:** never edit a shipped migration. Add one at the end of `MIGRATIONS` in `db-worker.js` and raise `VERSION` by one. Only add (tables, columns with a DEFAULT, indexes), never drop or rename. Each runs in a transaction after an automatic `pre-migrate` backup. A failed migration leaves the data as it was and the page read-only. A page older than the file is read-only too. Test with a copy of the worker that has `VERSION` and an extra migration, as in `private/LOCKED-ENGINEERING.md`.
- Pen ink (`window.__ink` in `components.js`, key family `ink:<page>`): a fixed canvas over the page, pen mode toggled by the Pen button. Pointer events: pen and mouse draw, a finger scrolls, a palm near the pen is ignored, the S Pen button or eraser end erases. Strokes are anchored to the nearest content block above them (paragraph, list item, code block, quote, table or figure, ids `b0`, `b1`... counted over the page's own blocks and skipping `.hl-ai` notes, bars and the footer; old strokes still use heading ids) with the y offset in pixels, and to the page width as a fraction, so turning the tablet or pasting an AI note above keeps the writing beside the same words (`measure` in `__ink`; checked by rotating the viewport and inserting a `.hl-ai` block). An anchor with no box right now (inside a closed `<details>`) hides its strokes until it shows again (`hid`, `hidden()`); they are not drawn, erased or lassoed, and a sticky note on it sits at the nearest visible ancestor, packed as delta integers, encrypted like highlights, capped at 2500 strokes or 1.5 MB per page. They are in the backup file because they are ordinary rows. Snap: holding the pen still for about half a second after a stroke turns it into a clean line, circle, ellipse, rectangle, triangle, polygon or arrow (`inkShape`; a snapped line follows the pen until lift). Level: drag a box round handwriting and `inkLevel` rotates each row onto its fitted slope (rows are grouped left to right with slope tolerance). Both are undoable (`mod` entries). Handwriting to text is not built: no reliable offline recogniser. While writing, the pen's predicted points (`getPredictedEvents`, up to 2 within 30 px) are drawn ahead of the tip for that frame only (`cur.pred`); they are never saved. Coalesced points (`getCoalescedEvents`) give the 120 Hz detail.
- Spaced repetition (`fsrsNext`, `choices`, `rate` in the flashcards block): FSRS-5 weights. A card seen again the same day uses FSRS's short-term rule (`w[17]`, `w[18]`; Good or Easy never lowers stability). Intervals of 3 days or more are spread a few percent at random like Anki (`fuzzIv`, still under the exam cap `examCap`), and no interval goes past `MAX_IV` (36500 days). Again comes back in 10 minutes and Good always lands after Hard.
- Library cards show `N flashcards, M studied, K due` (`fcMeta`, `window.__cardsStat`). The deck size is saved in `library-cards` (`{slug: n}`, in `DATA`, so it syncs) when a notebook page is opened or a whole deck is studied (`window.__cardsTotal`, `opts.whole`); a book's size is known after a whole-book run.
- Chapter footer (locked books): `Mark chapter done` (`book-done:<book>`) and `Flashcards finished` (`book-cards:<book>`, a tick that can be cleared, shown as a small square in the chapter list and beside the chapter on the book home, which also counts them: a `Flashcards finished` box with N of M and a bar in `.bk-stats`, full width under 600 px, and `N of M flashcards finished` in each section card); previous/next is one floating `.bk-mpager` pill on every width (hidden while the pen bar or paper panel is open; at 600 px and below it leaves the right corner to the back-to-top button, and `.bk-chap` moves the Pen and back-to-top buttons so none overlap; above 600 px the Pen button sits in the bottom corner and back-to-top above it, `Back to flashcards` (`.fc-chip`) goes bottom left above the pager, and the pager hides while the chapter sheet is open), with the full-title pager also at the end of the page.
- Lasso (`L`): circle ink to select it (a tap picks one stroke), drag to move, a swatch recolours, Delete removes, all undoable as `mod`/`del`. Sticky notes (`T`): text boxes kept in the same encrypted ink value (`{s, n}`), anchored like strokes, with their own colour, width and drag bar. `Card` turns the selection (or the drawing on screen) into a PNG on a flashcard.
- My cards: `ccards:<book>` (encrypted array of `{id, qt, at, img, ib, where, href}`) from the highlight pop-up (`Make card`) or ink (`Card`). They join the book's deck as kind `mine` through `__customCards`, and are deleted from the deck browser. Scratch pages: `scratch-list` (encrypted titles) plus `ink:/locked/scratch/<id>/`, opened inside the library at `/locked/#scratch=<id>` (`__scratchOpen`), which hides the library and runs `__ink(page, {path})`.
- Ask AI (in the highlight toolbar, `components.js` next to `openPop`): selecting text and tapping `Ask AI` opens an `.ai-card` beside it that calls Groq first and Gemini as the fallback (both free tiers) straight from the browser. Groq models are asked for from `/openai/v1/models` (cached 12 h in `ai-groq-models`) in the order `openai/gpt-oss-120b`, `gpt-oss-20b`, `qwen/qwen3.8-27b` (the Llama names no longer exist for the key); `gemini-flash-latest` answers when every Groq model fails (limit, 5xx, timeout, network, empty). A provider that hits a limit is skipped for 1 h (daily) or 30 s to 10 min (`ai-cool`); a rejected key (401, or Google's `API_KEY_INVALID`) is removed and the next provider used; a key whose Google project has the API turned off or that is limited to other uses (`SERVICE_DISABLED`, `API_KEY_*_BLOCKED`, kind `off`) is kept, cooled for an hour and explained (`AI_OFF`); the answer label shows which model answered. The card has a sticky `x` (`.ai-x`); it is closed only by `x`, Close or Esc, never by tapping outside (that lost answers). It shows the answer and shows the answer with Explain / Simpler / Example / Quiz me chips and a free question. The prompt asks for the idea first, then a short example, numbered steps for a process and fenced code for code (up to about 250 words, 2000 tokens, thinking off); the card is up to 680 px wide. Every sentence, numbered step and code block of an answer is a button (`aiBlocks`): tap the ones to keep (answers from several chips stack), pick one of five colours (remembered in `localStorage` `ai-color`), and the sticky footer `.ai-save` (always at the bottom of the card, disabled while an answer streams, hidden with a reason where no note can go) saves it two ways: `Add below` stores `{c: 1..5, ai: 1, v: "b", sq, note}` and `paint` shows a coloured `.hl-ai` block under the paragraph, list item (inside the `li`), table (after the table or its wrapper) or code block, with the selected text as its heading (`sq`, the text as picked, clipped on screen) and the answer as its body; `Add as comment` stores `v: "c"` and draws a small `button.hl-cm` after the sentence that opens `.hl-cpop` (a bottom sheet on phones) with the whole answer. Both are filled by `aiNoteFill`: each paragraph, list or code block is a `.hl-ai__part` with its own copy button (`partText` keeps list numbers and code as is), plus Copy all, Edit, a switch between block and comment, and Delete (asks first). Those buttons and the per-part copy buttons are folded behind a `.hl-ai__more` ⋯ button by default (`bar.hidden`, `is-open` on the note or `.hl-cpop__in`). The note's colour is only on its outline (`--note-c` set by `.hl-ai--cN`, a 1.5px border with a 4px left edge), the inside stays plain. Several notes on one sentence stack. Older notes without `v` are blocks. `.hl-ai` is in `HL_SKIP`, and its text can be selected. A note whose text changed in the book is found again by a shorter prefix or suffix (`locateLoose`, AI notes only); one that is gone is listed as changed and opens in the pop-up from the list. Notes are capped at `AI_NOTE_MAX` (12000 characters). On touch screens the selection toolbar docks at the bottom (`.hl-tool.is-dock`) so the phone's own text menu never covers it, and it keeps the selection's text and box (`pending.rect`, `pending.shown`) in case a tap clears the selection. The asked sentence itself is not coloured or clickable (`mark.hl--ai`, only the note's anchor). Answers and notes keep the models' Markdown and are drawn by `mdBlocks`/`mdInline`/`mdRender` (bold, italics, strike, inline code, headings, nested and numbered lists, quotes, tables, fenced code; links keep only their words; built with textContent, never innerHTML, so HTML in an answer shows as text; no lookbehind regexes, which would break the whole script on older Safari). Sentences never split inside a mark (`aiSents`), a picked list item or table keeps its Markdown in the note, and Copy and the highlight lists use the plain text (`mdPlain`). With nothing picked the newest answer is pasted whole. Any selection can be asked about: on text that cannot be highlighted (code, tables, maps, questions, flashcards, anything outside the page text) the toolbar shows only `Ask AI` (`is-code`). A note about code is anchored to the lead sentence above the block and shown under it (`code: 1`); outside the page text there is no place for a note, so only Copy is offered. The user's own API keys live only in `localStorage` as `ai-key-groq` (`gsk_...`) and `ai-key` (Gemini), each AES-GCM encrypted with the library unlock key (`aiSeal`/`aiLoad`; an old plain-text key is sealed on first use; a copy stays in memory for the open page and is wiped on Lock, through `lockHooks` in `__studyLocked`, which also runs the highlight tool's `cleanup`, so a key only works while the library is unlocked; a key sealed under an older password, after a rotation, gets its own "paste it again" message). They are not in the SQLite `DATA` set, so never in a database export or backup; never commit or print one. The Keys button in the card lists and removes them. The CSP `connect-src` in `_partials/header.html` allows only `https://api.groq.com`, `https://generativelanguage.googleapis.com` and (for sync) `https://api.github.com` besides `'self'`; the selected text is sent to those providers, so keep private text out of it. Bring-your-own-key only: a key can never be in the repo because the site is public. Answers stream in: Groq with `stream: true`, Gemini through `:streamGenerateContent?alt=sse`, read as server-sent events in `aiCall(at, prompt, ctl, onPart)`. While it streams the text so far is drawn formatted in `.ai-live` (`liveDraw`, once a frame, with a caret); its sentences become tappable when it ends. Timeouts: 25 s to the first piece, then 30 s between pieces. A provider that fails before 40 characters arrive is dropped and the next one starts fresh; a stream that breaks later keeps what came (`cut`, with a note). A Groq model that refuses streaming is asked again without it (`at.whole`).
- Landscape two-pane view (block before the library dashboard in `components.js`, CSS "Landscape two-pane view" in `elements.css`): in landscape at 1000 px and wider, while Ask AI (`.ai-card`) or flashcards (`.fc`) are open, `html.pane-on` docks them on the right (`--pane-w`, up to 680 px) and the page moves left with `body { margin-right }`, so the chapter stays readable and scrollable; the flashcards lose their scrim and scroll lock there. `pane-ai` hides the flashcards while Ask AI is on top. Not while the rough paper is open (`rp-open`). Floating buttons, the pager and pins shift left with it. The flashcards' keyboard handler ignores keys typed in Ask AI or a note.
- S Pen side button (in `__ink`, `onBarrel`): pressed and let go while the pen hovers (`buttons & 2`, or `button === 2` on pointerdown), each click turns Pen mode on, and the next click off (a hold over 600 ms is not a click). Held while the tip touches it still erases (`toolNow`), which is not a click either. Only the rough paper's pen acts while it is open, otherwise the page's. The button often never reaches Chrome on Galaxy tablets (Samsung keeps it for Air command, and there is no web event for it), so the toolbar's `Pen button` test (`penTest`) listens for 10 s and says whether it works or to use the on-screen Pen button. `window.__penButtonSeen` is the time the button was last seen.
- Study clock (last block of `src/components.js`, chip `.sc-chip` in the site header, on `/locked/` pages only): counts study time per day (`localStorage` `sc-log`, only while the tab is visible and you touched it in the last 3 minutes, shared `sc-last` so two tabs never double count), starts by itself once a day on `/locked/` pages (`sc-auto`), has a countdown timer (`sc-cd`, survives page changes, beeps and toasts at zero) and mock mode (`sc-mock`, `sc-hist`). A mock bar `.mock-bar` is added under the title of NeetCode 250 problems (`code`: 20/30/45 min, hides Pattern, Ask yourself, Plan and Before you move on) and of the 101 Interview Questions and Amazon Leadership pages (`talk`: 1/2/3 min, hides the whole guide); at the end a card asks Solved / Needed hints / Didn't finish, saved to the history in the popover. `KINDS` maps book slug to kind. Markup is only replaced when it changed (`setHtml`), so clicks are never lost to the 1 second redraw. No audio recording: it would need `media-src blob:` in the locked-page CSP.
- Offline saving (`__offlineSave`): six pages at a time, asks the browser to keep the copies (`storage.persist`), and the book home button shows how many pages are saved (`__offlineCount`). Unlocking also asks for persistent storage once a day (`keepSafe` in `__studyUnlocked`, `persist-ask` in localStorage); Chrome answers without a prompt and the Data dialog shows the result.
- Pinned notes (`drawPins`, next to `drawLists`): a highlight or note has `pin: 1` after `Pin` in its popup; pinned ones show in a fixed panel (`.hl-pins`, z 140, under the site header) at the top of the screen while reading, with `Full`/`Short` (whole text or two lines), `Hide`/`Show`, tap to jump to the text and `Unpin`. The two view choices are `localStorage` `pins-full` and `pins-open`; the pins themselves live in the encrypted highlights. Removing the highlight removes its pin.
- Rough paper (`__rough`, called after `__ink` on every non-book chapter): a `Paper` tab on the right edge (tap or pull) slides a panel in beside the chapter (full screen under 960 px); a swipe right on its top bar or the arrow puts it away, and `#rough` / `#rough=<sheet>` opens it. Sheets are `rough:<page>` (encrypted `{act, sheets:[{id,title,t,hgt,done,bg}]}`, `bg` is dots, blank, lines or grid) and each sheet's drawing is `ink:/locked/rough/<id>/`. The sheet is drawn with `__ink(page, {path, scroller, uiHost, cardBook, cardWhere, cardHref})`: with a `scroller` the engine reads that element's scroll and rect instead of the window, and only one chapter pen and one panel pen can exist. The menu and undo bar live on `body`, not in the panel, so the drawing layer (z 122) never covers them. Listed in the Scratch pages dialog and found by Search my notes. Rekey and backup cover `rough:` and `ink:/locked/rough/`. Scratch pages use the same paper styles and are wide (up to 1800 px).
- Search everything (Ctrl/Cmd+K palette, search module before `const KIND` in `components.js`): besides page titles it searches the text of every book and notebook and your own notes. The book text comes from `/locked/search-index.bin`, written by `protect.cjs` with the library (`buildSearch`: h1 to h3 sections `[url#id, title, where, text]` of every notebook, book home and chapter, ids as the browser gives them, gzipped then AES-GCM with the library key, `z: "gzip"`). Its `lib` field is the library payload's iv: the browser uses an index only while it matches the library it opened, so an index from an older build is never searched. When the file is missing or stale, `Search inside every book` builds the same index on the device (`buildSearch` in the browser, 3 pages at a time with an `X-Search-Build` header the service worker ignores) and keeps it encrypted in Cache Storage `search-v1` (never a name starting `locked-`, which `sw.js` deletes). Notes are read fresh from `gatherNotes()` each time the palette opens. Search is a plain scan (about 5 ms for 17 MB), every word must be in the same section. `rotate-password.cjs` re-encrypts the index and points it at the new library, or removes it if it can't. Locking drops it from memory.
- Sync across devices (`window.__sync`, after the search module; UI at the end of the Data dialog): every entry `LS.entries()` returns (all of the `DATA` set, with its change time, deletions included) goes to a private GitHub repository of the user's, in 16 files `s0.bin` ... `sf.bin` chosen by a hash of the key, each gzipped JSON `{v, items: {key: [value, time]}}` encrypted with the library key, so GitHub sees no titles, page names or counts. Only files that changed are sent, each PUT names the sha it replaces, and a 409/422 means download, merge, retry. Per key: the side that changed since the last sync (`sync-base`, exact times) wins; when both changed, `joinEntry` decrypts sealed values and joins lists by `id` (later `t`/`ts` wins for the same id), objects key by key, plain arrays as a union, and a kept value beats a deletion. Changes reach this device only after GitHub has the merged file, through `LS.apply`, which skips an entry edited here meanwhile. Deletions older than 90 days are dropped. Fine-grained tokens only (`github_pat_`, one repository, Contents read and write); classic tokens and public repositories are refused. Token and repo are sealed with the library key in `sync-cfg` (device only, like the AI keys); `sync-base`, `sync-sha`, `sync-last`, `sync-err` are device only too. It runs on unlock, 45 s after a change, when the page is hidden, and on Sync now; one run at a time (Web Lock `locked-sync`). A copy under another password is never overwritten without `Replace the GitHub copy`. CSP `connect-src` includes `https://api.github.com` for this.
- Search my notes (`__openNotesSearch`): decrypts highlights, notes, cards, sticky notes and scratch titles in memory and matches them there. There is deliberately no stored full-text index, because a readable index in the database would undo the encryption.
- Backup reminder: `backup-last`, `backup-first`, `backup-every` and `backup-snooze` stay in localStorage (device only). The library shows a banner when a copy is overdue (default every 7 days).
- Users get "Data and backup" in the library: download a copy, restore from a file, automatic copies (daily, before an update, before an import or restore). `Download for another device` writes one `.json` file (`LS.exportJson`: every entry in the `DATA` set, plus the study clock's `sc-log`, `sc-hist`, `sc-auto` and a few display choices listed in `DEVICE`; never AI keys, unlock records or the journal), and works with or without the database. `Restore from a file` takes `.json` or `.sqlite3`: a `.json` file is merged (`LS.importJson`, the file wins for keys it holds, nothing else is removed, keys outside `DATA` and `DEVICE` are ignored), after a `snap` worker op takes a `pre-import` copy where the database runs. A `.sqlite3` restore still needs the database.
- `sw.js` serves `sqlite3.mjs` and `sqlite3.wasm` from its cache first (they change only when replaced). Replace them together, from the same `@sqlite.org/sqlite-wasm` release.

## Practice problems (/locked/neetcode-*)

`window.__nc` in the study tools block of `components.js`, for any book whose slug starts with `neetcode`. Nothing about the problems is copied into the site: the list is the book's own chapters and the patterns are its sections (`group`). The book home is the plain book home trimmed: `home()` drops the whole overview from book.md (the intro, "How to use", "Topics" and "Problem tracker") and the summary line in the hero, the Topics stat tile, and moves the Book map (heading, `.bk-map`, legend) to the bottom, just before the reset button. There is no tracker list. Each problem page gets `.nc-pbar` under its title: Open on LeetCode, Hint, My approach, and Not yet / With hints / Solved / Easy, which schedule the next re-solve with the flashcard scheduler (`window.__fsrsPlan`: grade 1 to 4, Not yet comes back tomorrow, exam cap and fuzz as for cards). Progress is `nc:<book>` (`{v, p: {slug: {t, due, s, d, r, l, g, n, ok}}}`, plain, only slugs), approach notes are `ncnote:<book>` (encrypted with `encUpdate`, like highlights, and listed by Search my notes as "Approach"). Both are in `DATA`, so backup and sync carry them, and `ncnote:` is re-keyed on a password change. A finished mock on a problem (`code` kind) counts as an attempt (`window.__ncMock`). Hint calls `window.__askHint(title, el)`: the Ask AI card with hint chips (`HINT_TASKS`: Nudge, Bigger hint, Show the approach, Show code; Show code asks first), with no save buttons. Difficulty is not shown: the book does not carry it.

### Code editor (NeetCode problem pages)

`window.__ncCode(main, book, chapter)` (after `window.__ncMock`) adds a `</> Code editor` button to the front of `.nc-pbar__row` (put back after every bar redraw) and builds `section.ce`. The editor is CodeMirror 6, bundled with esbuild into `src/vendor/codemirror/cm.js` (`window.CM`, MIT, see `LICENSE.txt` there; rebuild it from the same npm packages, no lookbehind regexes) and loaded only when the editor opens; offline saving stores it on neetcode pages. If it can't load, the editor opens in Write mode (a plain `textarea.ce-ta`), which is also the switchable fallback for handwriting.

- Solutions: tabs, up to 12 per problem (`CE_MAX`), each with its own language (`CE_LANGS`: Python, Java, Go, Rust, JavaScript, TypeScript, generic starters only, never LeetCode signatures), renamed, duplicated, moved and deleted from the ⋯ menu. Saved as `ncode:<book>:<slug>` (in `DATA`, encrypted with `encUpdate`, merged tab by tab so another device's tabs are kept, re-keyed with the book, listed by Search my notes as "Code"). Each tab is its own workspace: the language menu sets that tab's language (a starter is swapped for the new language's starter; written code is kept as it is), `+` adds a tab, the active tab has an `×`, and a double tap renames it. Undo and redo use CodeMirror's history, or in Write mode (and when CodeMirror could not load) a history of their own per tab (`wRec`, `wStep`; edits within 0.7 s undo together). `showTab` must work with no `view`.
- Text input: `contentAttributes` turn off autocapitalise, autocorrect, autocomplete and spellcheck; pasted and composed text goes through `ceNorm` (curly quotes, NBSP, zero-width characters), so S Pen handwriting, Samsung Keyboard and typing can be mixed on one line. `onBarrel` and the ink layer ignore `.ce`. There is no on-screen key bar (removed at the user's request).
- Write mode colours: the textarea's text is transparent; `.ce-wl` behind it holds `pre.ce-hl` (the same code coloured by `ceTok`, a small per-language scanner in `CE_TOK` covering all six languages, built with text nodes) and `.ce-gut` line numbers (hidden when lines wrap). Both follow the textarea's scroll (`wScroll`) and are redrawn on input (`wPaint`, delayed for code over 30 KB). Font, size, padding, tab size and wrapping must stay identical in `.ce-ta`, `.ce-hl` and `.ce-gut`; ligatures are off in both editors.
- Layout (`lay()`): `html.ce-on` plus `ce-dock` (landscape, 1000 px and wider: docked on the right, `--ce-w` set by the grip, double tap resets; the page keeps only its text column, the site menu links hide, and `.locked--wide`'s screen-based margins are reset so the page is not pushed off the left edge), `ce-stack` (portrait, 700 px and wider both ways: problem above, editor below, `--ce-st-h`/`--ce-st-top` from `ce-h` and the visual viewport, grip on the top edge) or `ce-full` (phones: full screen with Problem / Code / Assistant view tabs, `ce-peek` while the problem shows). The AI help under the editor (dock and stack) starts folded to the `.ce-split` bar (`ai-min`, `ce-ai-open`): a tap toggles, a drag up opens it at that height, an answer opens it. The rough paper (`.rp-tab`) stays available over the editor; while it is open the editor drops under it (`html.ce-on.rp-open .ce`). `--ce-vh`/`--ce-vt` follow `visualViewport`, so the on-screen keyboard never covers the line. `ce-lang`, `ce-fs`, `ce-wrap` and `ce-open` (reopen on the next problem) are localStorage.
- Swap and the per-problem setup: the `Swap` button in the editor head (and `Swap back` in `.ce-aihead`) sets `html.ce-swapped` in dock and stack (never `ce-full`): `.ce-ai` stays inside `.ce` (so its delegated clicks and `$()` lookups still work) but is fixed to the problem's side (left of `--ce-w` in landscape, between the site header (`--ce-hd`) and `--ce-st-top` in portrait), and `.ce-qbox` takes the slot under the code with `drawQ()`'s copy of the page's Question section (ids stripped, pins included, pin buttons routed through the shared `pinClick`). The fold bar then folds the question. Each problem's setup (`sw` swapped, `w` dock width, `h` stack height, `ah` bottom slot height, `open` bottom slot open) is kept on this device in localStorage `ce-views` (`{"book/slug": {..., t}}`, newest 300) through `vGet`/`vSet`; the last choice made anywhere is also written to `ce-swap`, `ce-w`, `ce-h`, `ce-ai-h` and `ce-ai-open`, the defaults for a problem not set up yet. Never name a root class `ce-sw`: that is the colour swatch class. In dock, `html.ce-float-off` hides the floating pager and Pen while you scroll down.
- Assistant: `window.__aiStream(prompt, {signal, onPart, onStatus, deep})` (in the highlights closure, the same Groq then Gemini chain as Ask AI; `__aiReady`, `__aiKeys`). `CE_TASKS`: approach, next line (inline hint widget under the line, `HINT:`/`LINE:` answer, Show the line / Insert it / Next hint), explain line (inline), explain my code, complexity, check my code, show solution (asks first). Only the problem's Question section (`ceProblem`, up to 2400 characters) and the code with line numbers are sent, never the page's own solution text. `CE_RULES` asks for correctness first (read the code as written, check claims against the examples, say when unsure); Explain my code, Check my code and Show solution trace the examples. Code help asks with `deep: true` (gpt-oss reasoning `medium`, Gemini `thinkingBudget` 2048, temperature 0.2, bigger output limits); Ask AI and line by line hints stay quick.
- AI chats: every kind of help is a tab of its own (`CHAT_TABS`: approach, next, line, walk, cx, review, answer, ask), one saved conversation each, per problem, in `ncchat:<book>:<slug>` (in `DATA`, so backup and sync carry it; encrypted with `encUpdate`; re-keyed with the book; listed by Search my notes as "AI chat" and "Note from AI"). `{v, ch: {tab: [{id, ts, r: q|a, t, by, sub, x, lang}]}, pins: [{id, ts, t, c, k}]}`; removed records stay as `{id, ts, del}` so sync's `joinVal` (lists joined by id) does not bring them back; `chatTrim` keeps the newest 40 messages a tab and 60 pins. Tapping a tab shows its saved answers and asks only when it is empty; the tab's own button (`.ce-run`) asks again with the code as it is now; the box under it asks a follow-up that sends that tab's earlier messages (`history`, about 7000 characters). A next-line answer keeps its line in `x`, hidden behind Show the line. Answers keep streaming into their tab when you switch tabs or close the editor.
- Notes on the problem page (pins): `Add to question` on an answer opens pick mode (each Markdown block a tappable `.ce-pk`, or the S Pen selection inside the answer), a colour (five, `ce-pin-c` remembers the last) and Add; `Add code to the question` in the ⋯ menu adds the code or its selection (group `code`). `.ce-pins` is inserted below the Question section (after its examples and constraints, before the next heading), one section per chat (`PIN_GROUPS`, `pinGroupName`), each note with its colour only on the outline and left edge (page background inside), and colour dots, Copy and Remove behind a small ⋯ button (`pinOpen`). `pinTidy` cleans the Markdown when a note is added and when it is drawn: a lone numbered item loses its number, picked items are renumbered 1, 2, 3 as one list, code is left alone. It loads with the page, editor open or not, hides in mock mode, and is skipped by highlights, ink anchoring, the glossary and `ceProblem`. Line by line mode asks for the next-line hint 2.5 s after Enter, at most every 20 s. Keys: Ctrl+S save, Ctrl+Shift+I explain line, Ctrl+Shift+Enter next-line hint, Esc close.
- Lock: `preLock` hooks run with the key before `__studyLocked` forgets it, so the last edit is saved; then `lockHooks` remove the panel.

## Glossary pop-ups (/locked/ only)

`src/glossary.json` (`{v, terms: [{t, c, d, aka?, cs?}]}`: term, category, a one or two sentence definition in our own words, other names, `cs` for acronyms that only count in capitals) is read by `glossary` in `components.js` (`window.__glossary`, called from `enhanceProse` on locked pages). The first use of each term per section (between h1 to h3) becomes `span.gl` (dotted underline, `role="button"`, focusable); never inside code, links, headings, notes, flashcards or the Ask AI card, and the words themselves are not changed, so highlights, ink, search and copying are unaffected. Hover (mouse or S Pen, not a finger, not while the pen writes), tap or Enter opens `.gl-card`; Escape or tapping elsewhere closes it. "Hide term pop-ups" or the Data dialog checkbox sets localStorage `gl-off`. The file is fetched as `/glossary.json?v=<site version>` (it is part of the hash), cached by `sw.js` and saved by Save for offline. Add terms there; keep definitions short and accurate.

## App layer (/locked/ only)

The library is meant to feel like an installed app, not a website. Pieces:

- Design tokens in `_css/colors.css` `:root`: type scale `--fs-2xs` to `--fs-xl`, radii `--radius-xs`/`-sm`/`--radius`/`--radius-pill`, `--space-1` to `--space-6`, `--tap` (44 px), motion `--dur-1..3` and `--ease-spring`, `--focus-ring`, `--shadow-sm`/`-lg`, `--success`/`--danger`. Use them for anything new instead of raw values; `elements.css` already does.
- `body.locked-app` (set in `header.html` for locked pages) scopes the "App layer" block at the end of `elements.css`: press feedback, focus rings, 44 px targets on touch, dialogs that pop in, view-transition names (`bk-side`, `bk-mpager`, `ink-fab`, `app-tabs`) so they stay put while the page changes, slide direction from `html:active-view-transition-type(next|prev)`, and reduced-motion overrides.
- Chapters open instantly: the speculation rules prerender the next chapter. A prerendered page must not write anything or start anything until it is shown: `LS` holds writes in `held` while `document.prerendering` and flushes them on `prerenderingchange`, its slow-start timer waits for activation, and sync, the Pen restore and the study clock wait too. Anything new that writes or starts on load must do the same.
- The "App shell" IIFE (before the library dashboard in `components.js`): `pageswap`/`pagereveal` set the next/prev view-transition type (sessionStorage `vt-dir`); `window.__appTabs` draws the phone tab bar `.app-tabs` (600 px and below: Library, Search, Cards with the due count, My notes; hidden while the pen, flashcards, paper or palette are open); `#search` opens the palette; idle lock (`lock-idle` minutes, chosen in the Data dialog, `lock-active` shared between tabs) calls `__lockedLockNow()` when you have been away that long.
- The Pen stays on from one chapter to the next (sessionStorage `ink-pen`, page pen only).
- `manifest.webmanifest`: `launch_handler` reuses the open window, `display_override`, and a Search shortcut.

## Asset versions

`_partials/site-version.js` computes that hash; `src/index.html` also writes it to `/version.txt`. The "New version ready" block in `components.js` compares the page's own `?v=` with `/version.txt?t=<now>` (no-store) when the page opens, shows again, comes online and every 30 min, shares the answer between tabs in localStorage `ver-latest` (a tab reuses a fresh answer only when it matches its own version), and shows `.ver-bar` with Reload and Not now (sessionStorage `ver-later`). Reload waits up to 3 s for `window.__saving` (pending ink and highlight writes) and 4 s for `LS.flushAll`, then reloads that tab only. Offline it says to wait. `ver-tried` stops it offering the same update again for 10 min if the reload brought back the old page.

`header.html` adds `?v=<hash>` to `/style.css`, `/extras.css` and `/components.js`, a hash of their sources (`src/components.js`, `src/extras.css`, `src/style.css`, `src/_css/*`). GitHub Pages lets browsers cache for 10 minutes, so without it a new page can run an old script. Nothing to do by hand.
