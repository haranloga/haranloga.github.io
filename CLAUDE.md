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
4. Write content in `index.md` with EJS front matter:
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

## Code Blocks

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