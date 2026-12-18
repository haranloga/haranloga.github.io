# How to write a weekly TL;DR

This is the full process for one week's TL;DR on https://haranloga.github.io/tldr/, from picking the articles to publishing. Follow it as written, whether you're a person or an AI helping with the blog.

The short version: pick what was read this week, write 3 or 4 short bullets per article saying **what the writer is telling you**, check it locally, then push.

---

## 1. What a TL;DR week is

- One page per week: `/tldr/<Monday's date>/`, for example `/tldr/2026-11-30/` for the week Mon Nov 30 to Sun Dec 6.
- It lists what was read that week, grouped by topic, with a few bullets per piece.
- It is a record of **the writers' messages**, in our own words. It is not a review, an opinion piece or an analysis.
- The `/tldr/` page lists every week as a card: the title, the date range, the first 5 article titles as links, and the tags.

---

## 2. Choose the articles

### Where they come from

The source is the **Blog Tracker** in the notes app (`http://localhost:3000/#blog-tracker`):

- **AI system notes** (`#blog-tracker/notes`) lists the posts that have been studied. A post with a **📄 System notes** button has notes; those are the ones that go in the TL;DR.
- **New posts** (`#blog-tracker/home`) groups posts by "This week" and "Last week". Read posts are struck through.

### Rules

- Include only posts that have **System notes**. If a post has no notes, it wasn't studied, so leave it out.
- Include only posts **published in that week** (Monday to Sunday). A post from an earlier week with new notes does not belong in this week. For example, a Nov 6 post stays out of the week of Nov 30.
- Each post goes in once.
- There's no minimum or maximum. One good item is a valid week.

### What to collect for each post

| Field | Where to get it | Example |
|---|---|---|
| Title | The post's title, exactly as written | `Post-quantum cryptography is still safe` |
| Link | The post's own URL (the title in the tracker links to it) | `https://blog.cloudflare.com/pq-is-still-safe/` |
| Source | The blog's name, as the tracker shows it | `Cloudflare Blog` |
| Points | The **TL;DR**, **The system** and **How it works** sections of the System notes | — |

Always use the link to the original article, never a link to the notes app. `localhost` links don't work for readers.

---

## 3. Create the week

From the blog folder:

```bash
node scripts/new-tldr.cjs              # this week
node scripts/new-tldr.cjs 2026-11-30   # the week containing that date
```

This creates `src/tldr/<Monday>/` with `meta.json` and `index.md`, unpublished. If the folder already exists, the script says so and changes nothing.

The folder name **must** be the Monday. It sets the URL, the order and the date range shown. Don't create the folder by hand with any other date: the pre-commit check refuses a published week that isn't on a Monday, and the site hides it.

---

## 4. meta.json

```json
{
    "title": "Stolen sessions, galactic lattice attacks and agent swarms",
    "tags": [
        "Identity",
        "Phishing",
        "Post-quantum cryptography",
        "AI agents",
        "Multi-agent systems"
    ],
    "published": true
}
```

| Field | Rule |
|---|---|
| `title` | Name the week after its subjects, in a few words, lower case after the first word. Don't put the date in it: the date range is shown next to it. If you leave it out, the week is called "Week of Nov 30, 2026". |
| `description` | **Leave it out.** The items speak for themselves. Add one only if a single sentence really adds something the titles don't. |
| `tags` | 3 to 6 tags covering the subjects of the week. Reuse spellings already on the site (check `/tags/` and older weeks), for example `AI agents`, not `AI Agents` in one week and `Agents` in another. |
| `published` | `false` while writing. `true` when it's done. Only `true` (the JSON value, not the string `"true"`) publishes it. |

Keep the JSON valid: double quotes, no trailing comma. A broken `meta.json` stops the whole site from building, and the pre-commit check catches it.

---

## 5. index.md

### The header and footer lines

Leave the template's first block (`<% ... %>` and the `tldr-header.html` line) and the last line (`tldr-footer.html`) exactly as they are. Write only between them.

### The structure

```markdown
## Application Security

### [How Session Token Theft Works and How CrowdStrike Stops It](https://www.crowdstrike.com/en-us/blog/how-session-token-theft-works-how-crowdstrike-stops-it/)
CrowdStrike blog

- First point.
- Second point.
- Third point.

## Cryptography

### [Post-quantum cryptography is still safe](https://blog.cloudflare.com/pq-is-still-safe/)
Cloudflare Blog

- First point.
```

- **No intro paragraph.** Start straight with the first `##` topic.
- `##` is a **topic**. `###` is **one article**, written as `### [Exact title](https://link)`.
- The line straight under the `###` is the **source** (the blog's name). It's shown small and grey.
- Then the bullets.

### Topics

Use the blog's categories so topics stay the same from week to week:

- `AI Security`: LLMs, agents, RAG, multi-agent systems, AI attacks and defences
- `Application Security`: web, identity, sessions, phishing, code, APIs
- `Cloud Security`: IAM, cloud posture, Kubernetes
- `DevSecOps & MLOps`: CI/CD and ML pipelines
- `Backend Engineering`: services, distributed systems
- `Malware & Integrity`
- `Machine Learning`

You can add a topic when nothing fits, for example `Cryptography`. Reuse it with the same spelling afterwards.

Order topics by what matters most that week. One topic with one article is fine.

### Characters to watch in headings

- Write `<` as `\<` or put it in backticks. Markdown treats `<word>` as HTML and hides it.
- Titles with `&`, quotes or parentheses are fine.
- Links with parentheses (Wikipedia) work.

---

## 6. Writing the bullets

This is the part that matters most.

### The rule: give the writer's message

Each bullet says **what the writer is telling the reader**, in our own words. Picture someone asking "what did that article say?" and answer only that.

**Don't add:**

- your own analysis or opinions ("From a security view...", "This shows that...")
- advice the writer didn't give ("Worth detecting: ...", "How to read a headline: ...")
- judgements of the article ("This is vendor marketing", "no numbers given")
- lessons that link several articles together

**Do:**

- Name the writer in the first bullet: "CrowdStrike explains...", "Cloudflare's view on...", "Philipp Schmid describes...".
- Keep the writer's own numbers and examples: "4 agents finish about 2x faster but use about 2x the tokens", "under five minutes".
- Keep their conclusion: what they want the reader to take away.

### Length

- **3 or 4 bullets per article.** Never more than 4.
- One sentence per bullet, two at most.
- Shorter is better. If a bullet needs "and also", split it or cut it.

### The usual shape

1. **What it is and the main message.** Who says what, in one sentence.
2. **How it works,** or the key evidence.
3. **The key fact or number** the writer leans on.
4. *(optional)* **The writer's conclusion or answer:** their product, their recommendation, their verdict.

### Example: good

```markdown
### [What Are Agent Swarms?](https://www.philschmid.de/what-are-agent-swarms)
Philipp Schmid

- Philipp Schmid describes swarms as peer agents working in parallel on one goal, sharing leads on a common message board instead of reporting only to an orchestrator.
- The parts: a coordinator that writes briefs, isolated workers with their own context and worktree, an append-only board, and an independent verifier.
- The cost: 4 agents finish about 2x faster than 1 but use about 2x the tokens, so small tasks are better left to a single agent.
```

### Example: not wanted

```markdown
- From a security view, the board and the per-worker sandboxes are the trust boundaries.   ← our analysis, not the writer's
- Worth detecting: new MFA enrollments and inbox rules.                                     ← our advice
- The product half of the post is vendor claims with no numbers.                           ← our judgement
- How to read a cryptanalysis headline: separate the asymptotic result from the cost.      ← a lesson we drew
```

### Using the System notes

The System notes are long: TL;DR, architecture, step by step, trade-offs, interview questions, a build-it-yourself lab, terms. For the TL;DR, use mainly:

- the **TL;DR** block (What / Key insight / Why it matters)
- **The system** (what it is, who uses it)
- one or two key facts from **How it works**

Ignore the interview questions, the mini-lab, the terms list, and anything the notes mark as "background" or "my reading". Those are the note-writer's additions, not the article's message.

Rewrite in your own words. Don't paste sentences from the article or the notes. Quote a few words only if the exact phrase is the point.

---

## 7. Check it locally

Always look at it before pushing.

```bash
node scripts/check-code-blocks.cjs
blargh --in src --out html
cd html && python -m http.server 8765
```

Open:

- `http://localhost:8765/tldr/`: the week's card shows the title, the date range, the article titles as links, and the tags.
- `http://localhost:8765/tldr/<Monday>/`: topics, articles, sources and bullets read well; the date range is right; every link opens the right article.

For a clean build (when a page looks stale), empty `html/` first. Stop any local server before deleting the folder.

### What the pre-commit check refuses (for a published week)

| Problem | Fix |
|---|---|
| `meta.json` isn't valid JSON | Fix the quotes or commas |
| Folder isn't a Monday | Rename it to the Monday the message names |
| Template text left (`example.com`, "Article title", the placeholder lines) | Replace or delete it |
| No `###` items | Add at least one article |
| An item links to anything but `https://...` or `/site/path` | Use the article's real web address |
| The same link appears twice | Keep it once, under the topic that fits best |

### What the site handles by itself

- More than 5 articles: the card shows the first 5 and "+ N more →". The week's own page shows everything.
- A week without a title is called "Week of <date>".
- Unpublished weeks aren't on the TL;DR page, in the sitemap or in `llms.txt`, and they're marked `noindex`. Once pushed, though, they can be opened at their URL, like post drafts.

---

## 8. Publish

1. Set `"published": true` in `meta.json`.
2. Commit only that week's folder (and any other files you deliberately changed):

   ```bash
   git add src/tldr/2026-11-30
   git commit -m "TL;DR: week of Nov 30, 2026"
   git pull --rebase --autostash
   git push
   ```

3. GitHub Actions builds and deploys in a minute or two. Check the live pages:
   - `https://haranloga.github.io/tldr/`
   - `https://haranloga.github.io/tldr/<Monday>/`

Don't commit `CLAUDE.md` changes, the `html/` folder, or anything with keys in it.

---

## 9. Updating a week later

- If a post from that week gets System notes later, add it to that week and push again. The week an article belongs to is set by its publish date (section 2), not by when it was studied.
- Fix typos freely.
- Never rename a published week's folder: it breaks its URL.

---

## 10. Checklist

Before pushing, every line should be true:

- [ ] The folder is the Monday of the week (`YYYY-MM-DD`).
- [ ] Only posts with System notes, published that week.
- [ ] Each article is `### [Exact title](original https link)`, with the source on the next line.
- [ ] Topics use the usual names.
- [ ] No intro paragraph and no `description` (unless it really adds something).
- [ ] 3 or 4 short bullets per article.
- [ ] The first bullet names the writer ("X explains...").
- [ ] Every bullet is the writer's message: no analysis, advice or judgement of our own.
- [ ] The writer's own numbers are kept and correct.
- [ ] `meta.json` has a short title, 3 to 6 tags with existing spellings, and `"published": true`.
- [ ] `node scripts/check-code-blocks.cjs` passes.
- [ ] Checked locally: the card and the page look right, and every link opens the right article.
