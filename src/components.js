const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

class ThemeToggle extends HTMLElement {
    darkIcon = `<%= render("./_icons/moon-line.svg")%>`;
    lightIcon = `<%= render("./_icons/sun-line.svg")%>`;

    connectedCallback() {
        this.style.display = "inline-flex";
        this.render();
    }

    currentTheme() {
        return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    }

    render() {
        const theme = this.currentTheme();
        const next = theme === "dark" ? "light" : "dark";
        this.innerHTML = `<button type="button" class="theme-toggle" aria-label="Switch to ${next} theme" title="Switch to ${next} theme"><i class="icon">${theme === "dark" ? this.darkIcon : this.lightIcon}</i></button>`;
        this.querySelector("button").addEventListener("click", () => {
            document.documentElement.setAttribute("data-theme", next);
            try { localStorage.setItem("theme", next); } catch {}
            this.render();
            this.querySelector("button").focus();
        });
    }
}
customElements.define("theme-toggle", ThemeToggle);

class QuoteLink extends HTMLElement {
    quotesIcon = `<%= render("./_icons/double-quotes-r.svg")%>`;

    static get observedAttributes() {
        return ["href"];
    }

    attributeChangedCallback() {
        this.render();
    }

    connectedCallback() {
        this.style.display = "inline-flex";
        this.render();
    }

    render() {
        this.innerHTML = `<a href="${this.getAttribute("href") || ""}" class="inline-flex items-baseline" style="color: var(--accent); font-size: 12px; transform: translateY(-6px);"><span>[</span><i class="icon" style="width: 12px;">${this.quotesIcon}</i><span>]</span></a>`;
    }
}
customElements.define("q-l", QuoteLink);

// Images still downloading fade in when ready (already-loaded ones are left alone),
// and blocks that start below the fold ease in once as they scroll into view.
// Anything visible on first paint is never hidden, so there's no flash.
const REVEAL = [
    ".proj-card",
    ".post-row",
    ".feature-list > li",
    ".section-head",
    ".topic-grid > *",
    ".tag-index > *",
    ".about-section",
    ".prose > figure",
    ".prose > pre",
    ".prose > table",
    ".prose > .pdf-viewer",
    ".post-footer",
].join(",");

function initMotion() {
    document.querySelectorAll(".proj-card__img, .prose img, .about img").forEach((img) => {
        if (img.complete && img.naturalWidth) return;
        img.classList.add("img-pending");
        const done = () => {
            img.classList.remove("img-pending");
            img.classList.add("img-loaded");
        };
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true });
    });

    if (!prefersReducedMotion() && "IntersectionObserver" in window) {
        const fold = window.innerHeight;
        const targets = Array.from(document.querySelectorAll(REVEAL)).filter(
            (el) => !el.parentElement.closest(REVEAL) && el.getBoundingClientRect().top > fold
        );
        const io = new IntersectionObserver(
            (entries) => {
                let i = 0;
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    const el = entry.target;
                    io.unobserve(el);
                    const delay = Math.min(i++, 4) * 70;
                    el.style.setProperty("--reveal-delay", delay + "ms");
                    el.classList.add("revealed");
                    // Hand the element back its own transitions once it has settled
                    setTimeout(() => {
                        el.classList.remove("will-reveal", "revealed");
                        el.style.removeProperty("--reveal-delay");
                    }, delay + 700);
                });
            },
            { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
        );
        targets.forEach((el) => {
            el.classList.add("will-reveal");
            io.observe(el);
        });
    }
}

// Copy buttons, long-code collapse and click-to-zoom images for prose in
// scope: the whole page on load, and unlocked content on protected pages
function enhanceProse(scope) {
    // Copy buttons on code blocks
    scope.querySelectorAll(".prose pre").forEach((pre) => {
        const code = pre.querySelector("code");
        if (!code || code.classList.contains("language-markmap")) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "code-copy-btn";
        btn.textContent = "Copy";
        btn.addEventListener("click", () => {
            navigator.clipboard.writeText(code.innerText).then(() => {
                btn.textContent = "Copied";
                setTimeout(() => { btn.textContent = "Copy"; }, 1500);
            });
        });
        pre.appendChild(btn);
    });

    // Code blocks over 15 lines collapse behind an Expand button; one left
    // expanded auto-collapses again once scrolled fully out of view.
    {
        const LINES_BEFORE_COLLAPSE = 15;
        const io = "IntersectionObserver" in window
            ? new IntersectionObserver((entries) => {
                  entries.forEach((entry) => {
                      if (!entry.isIntersecting) entry.target.collapseCode?.();
                  });
              }, { threshold: 0 })
            : null;

        scope.querySelectorAll(".prose pre").forEach((pre) => {
            const code = pre.querySelector("code");
            if (!code || code.classList.contains("language-markmap")) return;
            const lineCount = code.innerText.replace(/\n$/, "").split("\n").length;
            if (lineCount <= LINES_BEFORE_COLLAPSE) return;

            const style = getComputedStyle(pre);
            const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.6;
            const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
            const collapsedHeight = Math.round(lineHeight * LINES_BEFORE_COLLAPSE + padY);

            pre.classList.add("code-collapsible");
            pre.style.maxHeight = collapsedHeight + "px";

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "code-expand-btn";
            btn.textContent = "Expand";
            pre.collapseCode = () => {
                if (!pre.classList.contains("code-expanded")) return;
                pre.classList.remove("code-expanded");
                pre.style.maxHeight = collapsedHeight + "px";
                btn.textContent = "Expand";
                // Expanding/collapsing shifts every heading below it, so nudge
                // the floating TOC's scroll-spy (it only listens for scroll)
                window.dispatchEvent(new Event("scroll"));
            };
            btn.addEventListener("click", () => {
                const expanded = pre.classList.toggle("code-expanded");
                pre.style.maxHeight = expanded ? "none" : collapsedHeight + "px";
                btn.textContent = expanded ? "Collapse" : "Expand";
                window.dispatchEvent(new Event("scroll"));
            });
            pre.appendChild(btn);
            io?.observe(pre);
        });
    }

    // Click (or Enter/Space on) a post image or the cover to see it full size;
    // Esc, click or scroll closes it. Skips images inside links, which already
    // go somewhere. For a <picture>, the zoom shows the largest srcset file,
    // not the phone-size one the page may have loaded.
    const largestSrc = (img) => {
        const source = img.closest("picture")?.querySelector("source[srcset]");
        if (!source) return img.currentSrc || img.src;
        const best = source.srcset.split(",")
            .map((s) => s.trim().split(/\s+/))
            .map(([url, w]) => ({ url, w: parseInt(w, 10) || 0 }))
            .sort((a, b) => b.w - a.w)[0];
        return best ? new URL(best.url, img.baseURI).href : img.currentSrc || img.src;
    };
    scope.querySelectorAll(".prose img, .post-cover img").forEach((img) => {
        if (img.closest("a")) return;
        img.dataset.zoomable = "";
        img.tabIndex = 0;
        img.setAttribute("role", "button");
        img.setAttribute("aria-label", "Enlarge image" + (img.alt ? ": " + img.alt : ""));
        const open = () => {
            const overlay = document.createElement("div");
            overlay.className = "img-zoom";
            overlay.setAttribute("role", "dialog");
            overlay.setAttribute("aria-modal", "true");
            overlay.setAttribute("aria-label", img.alt || "Image");
            overlay.tabIndex = -1;
            const full = document.createElement("img");
            full.src = largestSrc(img);
            full.alt = img.alt;
            overlay.appendChild(full);
            const close = () => {
                overlay.remove();
                document.removeEventListener("keydown", onKey);
                window.removeEventListener("scroll", close);
                img.focus({ preventScroll: true });
            };
            const onKey = (e) => { if (e.key === "Escape") close(); };
            overlay.addEventListener("click", close);
            document.addEventListener("keydown", onKey);
            window.addEventListener("scroll", close, { passive: true, once: true });
            document.body.appendChild(overlay);
            overlay.focus({ preventScroll: true });
        };
        img.addEventListener("click", open);
        img.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                open();
            }
        });
    });
}
window.__enhanceProse = enhanceProse;

document.addEventListener("DOMContentLoaded", () => {
    // Load-in motion only runs while someone is watching: prerendered pages start it
    // on activation, and pages opened in a background tab skip it entirely
    if (document.prerendering) document.addEventListener("prerenderingchange", initMotion, { once: true });
    else if (document.visibilityState === "visible") initMotion();

    // KaTeX styling is about 22KB and few posts use maths, so it loads only
    // when the page actually contains rendered maths
    if (document.querySelector(".katex")) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "/katex.css";
        document.head.appendChild(link);
    }

    enhanceProse(document);

    // Copy-link share button
    document.querySelectorAll("[data-copy-link]").forEach((btn) => {
        btn.addEventListener("click", () => {
            navigator.clipboard.writeText(window.location.href.split("#")[0]).then(() => {
                btn.classList.add("is-copied");
                btn.setAttribute("aria-label", "Link copied");
                setTimeout(() => {
                    btn.classList.remove("is-copied");
                    btn.setAttribute("aria-label", "Copy link");
                }, 1600);
            });
        });
    });

    // Copy the text of another element: <button data-copy-text="#id">
    document.querySelectorAll("[data-copy-text]").forEach((btn) => {
        const label = btn.textContent;
        btn.addEventListener("click", () => {
            const target = document.querySelector(btn.dataset.copyText);
            if (!target || !navigator.clipboard) return;
            navigator.clipboard.writeText(target.innerText.trim()).then(() => {
                btn.textContent = "Copied";
                setTimeout(() => { btn.textContent = label; }, 1600);
            });
        });
    });

    // Share buttons are <button>s so URL-based content blockers don't hide them
    const shareTargets = {
        linkedin: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
        x: (u, t) => `https://x.com/intent/post?url=${u}&text=${t}`,
        hn: (u, t) => `https://news.ycombinator.com/submitlink?u=${u}&t=${t}`,
        reddit: (u, t) => `https://www.reddit.com/submit?url=${u}&title=${t}`,
    };
    document.querySelectorAll("[data-share]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const build = shareTargets[btn.dataset.share];
            if (!build) return;
            window.open(build(btn.dataset.shareUrl || "", btn.dataset.shareText || ""), "_blank", "noopener,width=600,height=640");
        });
    });

    // Back to top
    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "back-to-top";
    backBtn.setAttribute("aria-label", "Back to top");
    backBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>';
    document.body.appendChild(backBtn);
    backBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" }));

    // Reading progress for long-form pages
    const progressRoot = document.querySelector("[data-progress]");
    let progressBar = null;
    if (progressRoot) {
        progressBar = document.createElement("div");
        progressBar.className = "reading-progress";
        progressBar.setAttribute("aria-hidden", "true");
        document.body.appendChild(progressBar);
    }

    const onScroll = () => {
        backBtn.classList.toggle("visible", window.scrollY > 600);
        if (progressBar) {
            const top = progressRoot.getBoundingClientRect().top + window.scrollY;
            const span = Math.max(1, progressRoot.offsetHeight - window.innerHeight);
            const progress = Math.min(1, Math.max(0, (window.scrollY - top) / span));
            progressBar.style.transform = `scaleX(${progress})`;
        }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();

    // Typewriter: rotate the words listed in data-words
    document.querySelectorAll(".type-rotate").forEach((el) => {
        let words;
        try { words = JSON.parse(el.dataset.words); } catch { return; }
        if (!Array.isArray(words) || words.length < 2 || prefersReducedMotion()) return;

        const cursor = document.createElement("span");
        cursor.className = "type-cursor";
        cursor.setAttribute("aria-hidden", "true");
        el.after(cursor);
        el.setAttribute("aria-label", words.join(", "));

        let wordIdx = 0;
        let charIdx = words[0].length;
        let deleting = true;
        const TYPE_MS = 60, DELETE_MS = 32, HOLD_MS = 2400, GAP_MS = 300;

        const tick = () => {
            const word = words[wordIdx];
            charIdx += deleting ? -1 : 1;
            el.textContent = word.slice(0, charIdx);
            if (deleting && charIdx <= 0) {
                deleting = false;
                wordIdx = (wordIdx + 1) % words.length;
                return setTimeout(tick, GAP_MS);
            }
            if (!deleting && charIdx >= words[wordIdx].length) {
                deleting = true;
                return setTimeout(tick, HOLD_MS);
            }
            setTimeout(tick, deleting ? DELETE_MS : TYPE_MS);
        };
        setTimeout(tick, HOLD_MS);
    });

    // Filterable lists (Writing, Projects): search + category + tag + sort,
    // mirrored in the URL (?q=&category=&tag=&sort=) so filtered views can be linked
    document.querySelectorAll("[data-listing]").forEach((listing) => {
        const controls = listing.querySelector("[data-listing-controls]");
        const root = listing.querySelector("[data-listing-items]");
        if (!controls || !root) return;
        const items = Array.from(root.querySelectorAll("[data-item]"));
        const groups = Array.from(root.querySelectorAll("[data-group]"));
        const search = controls.querySelector("[data-filter-search]");
        const catButtons = Array.from(controls.querySelectorAll("[data-category]"));
        const typeButtons = Array.from(controls.querySelectorAll("[data-filter-types] [data-type]"));
        const picker = controls.querySelector("[data-tag-picker]");
        const tagButtons = Array.from(controls.querySelectorAll("[data-tag]"));
        const tagSearch = controls.querySelector("[data-tag-search]");
        const tagNone = controls.querySelector("[data-tag-none]");
        const tagPopular = controls.querySelector("[data-tag-popular]");
        const tagAll = Array.from(controls.querySelectorAll("[data-tag-all] [data-tag]"));
        const activeBar = controls.querySelector("[data-active-filters]");
        const countEl = controls.querySelector("[data-result-count]");
        const sortEl = controls.querySelector("[data-sort]");
        const emptyEl = listing.querySelector("[data-listing-empty]");
        const noun = [controls.dataset.noun || "item", controls.dataset.nounPlural || "items"];

        const params = new URLSearchParams(location.search);
        const state = {
            q: params.get("q") || "",
            category: params.get("category") || "",
            tag: params.get("tag") || "",
            type: params.get("type") || "",
            sort: params.get("sort") === "old" ? "old" : "new",
        };
        // Ignore values that don't exist on this page (e.g. an old link)
        if (!catButtons.some((b) => b.dataset.category === state.category)) state.category = "";
        if (!tagButtons.some((b) => b.dataset.tag === state.tag)) state.tag = "";
        if (!typeButtons.some((b) => b.dataset.type === state.type)) state.type = "";

        const labelFor = (buttons, attr, value) => {
            const b = buttons.find((x) => x.dataset[attr] === value);
            return b ? b.dataset.label || value : value;
        };

        const syncUrl = () => {
            const p = new URLSearchParams();
            if (state.q) p.set("q", state.q);
            if (state.category) p.set("category", state.category);
            if (state.tag) p.set("tag", state.tag);
            if (state.type) p.set("type", state.type);
            if (state.sort === "old") p.set("sort", "old");
            const qs = p.toString();
            history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
        };

        const renderActive = () => {
            const chips = [];
            if (state.type) chips.push(["type", "Type", labelFor(typeButtons, "type", state.type)]);
            if (state.category) chips.push(["category", "Category", labelFor(catButtons, "category", state.category)]);
            if (state.tag) chips.push(["tag", "Tag", labelFor(tagButtons, "tag", state.tag)]);
            if (state.q) chips.push(["q", "Search", "“" + state.q + "”"]);
            activeBar.hidden = chips.length === 0;
            activeBar.innerHTML = "";
            chips.forEach(([key, kind, label]) => {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "active-chip";
                b.dataset.remove = key;
                b.setAttribute("aria-label", "Remove " + kind.toLowerCase() + " filter " + label);
                b.innerHTML = '<span class="active-chip__kind"></span><span class="active-chip__label"></span><span aria-hidden="true">×</span>';
                b.querySelector(".active-chip__kind").textContent = kind;
                b.querySelector(".active-chip__label").textContent = label;
                activeBar.appendChild(b);
            });
            if (chips.length > 1) {
                const clear = document.createElement("button");
                clear.type = "button";
                clear.className = "text-button";
                clear.dataset.clearFilters = "";
                clear.textContent = "Clear all";
                activeBar.appendChild(clear);
            }
        };

        const applySort = () => {
            const dir = state.sort === "old" ? 1 : -1;
            const byDate = (a, b) => dir * String(a.dataset.date || a.querySelector("[data-date]")?.dataset.date || "").localeCompare(String(b.dataset.date || b.querySelector("[data-date]")?.dataset.date || ""));
            if (groups.length) {
                groups.forEach((g) => {
                    const ul = g.querySelector("ul");
                    Array.from(ul.children).sort(byDate).forEach((li) => ul.appendChild(li));
                });
                groups.sort(byDate).forEach((g) => root.appendChild(g));
            } else {
                items.slice().sort(byDate).forEach((el) => root.appendChild(el.closest("li") || el));
            }
        };

        const apply = () => {
            const terms = state.q.toLowerCase().trim().split(/\s+/).filter(Boolean);
            let visible = 0;
            items.forEach((item) => {
                const haystack = item.dataset.search || "";
                const tags = (item.dataset.tags || "").split("|");
                const match =
                    terms.every((t) => haystack.includes(t)) &&
                    (!state.category || item.dataset.category === state.category) &&
                    (!state.tag || tags.includes(state.tag)) &&
                    (!state.type || (item.dataset.type || "article") === state.type);
                (item.closest("li") || item).hidden = !match;
                if (match) visible++;
            });
            groups.forEach((g) => {
                g.hidden = !g.querySelector("li:not([hidden])");
            });
            const filtered = terms.length || state.category || state.tag || state.type;
            countEl.textContent = filtered
                ? `${visible} of ${items.length} ${items.length === 1 ? noun[0] : noun[1]}`
                : `${items.length} ${items.length === 1 ? noun[0] : noun[1]}`;
            if (emptyEl) emptyEl.hidden = visible !== 0;
            catButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.category === state.category)));
            tagButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tag === state.tag)));
            typeButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.type === state.type)));
            if (picker) picker.classList.toggle("is-active", !!state.tag);
            renderActive();
            syncUrl();
        };

        const clearAll = () => {
            state.q = state.category = state.tag = state.type = "";
            search.value = "";
            apply();
        };

        search.value = state.q;
        if (sortEl) sortEl.value = state.sort;

        search.addEventListener("input", () => {
            state.q = search.value.trim();
            apply();
        });
        search.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                search.value = "";
                state.q = "";
                apply();
                search.blur();
            }
        });

        catButtons.forEach((b) =>
            b.addEventListener("click", () => {
                state.category = b.dataset.category;
                apply();
            })
        );

        typeButtons.forEach((b) =>
            b.addEventListener("click", () => {
                state.type = b.dataset.type;
                apply();
            })
        );

        tagButtons.forEach((b) =>
            b.addEventListener("click", () => {
                state.tag = state.tag === b.dataset.tag ? "" : b.dataset.tag;
                if (picker) picker.open = false;
                apply();
            })
        );

        if (tagSearch) {
            // While searching, hide "Popular" and filter the full list only
            tagSearch.addEventListener("input", () => {
                const q = tagSearch.value.toLowerCase().trim();
                if (tagPopular) tagPopular.hidden = !!q;
                let shown = 0;
                tagAll.forEach((b) => {
                    const hit = !q || (b.dataset.label || "").toLowerCase().includes(q);
                    b.hidden = !hit;
                    if (hit) shown++;
                });
                if (tagNone) tagNone.hidden = shown !== 0;
            });
        }

        if (picker) {
            picker.addEventListener("toggle", () => {
                if (picker.open && tagSearch && window.matchMedia("(pointer: fine)").matches) tagSearch.focus();
            });
            document.addEventListener("click", (e) => {
                if (picker.open && !picker.contains(e.target)) picker.open = false;
            });
            picker.addEventListener("keydown", (e) => {
                if (e.key === "Escape") {
                    picker.open = false;
                    picker.querySelector("summary").focus();
                }
            });
        }

        if (sortEl) {
            sortEl.addEventListener("change", () => {
                state.sort = sortEl.value === "old" ? "old" : "new";
                applySort();
                syncUrl();
            });
        }

        listing.addEventListener("click", (e) => {
            const remove = e.target.closest("[data-remove]");
            if (remove) {
                const key = remove.dataset.remove;
                state[key] = "";
                if (key === "q") search.value = "";
                apply();
                return;
            }
            if (e.target.closest("[data-clear-filters]")) clearAll();
        });

        if (state.sort === "old") applySort();
        apply();
    });

    // "/" or Ctrl/Cmd+K: focus the page's search box, or open Writing's search
    // from any page that has none (posts/index.html focuses it on #search)
    document.addEventListener("keydown", (e) => {
        const slash = e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey;
        const cmdK = (e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
        if (!slash && !cmdK) return;
        const active = document.activeElement;
        if (slash && active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)) return;
        e.preventDefault();
        const search = document.querySelector("[data-search-input]");
        if (search) {
            search.focus();
            search.select();
        } else {
            location.href = "/posts/#search";
        }
    });
    // Arriving at, or clicking the header's search icon on, /posts/#search
    const focusSearchFromHash = () => {
        if (location.hash !== "#search") return;
        const search = document.querySelector("[data-search-input]");
        if (search) {
            search.focus();
            history.replaceState(null, "", location.pathname + location.search);
        }
    };
    focusSearchFromHash();
    window.addEventListener("hashchange", focusSearchFromHash);

    // Printing shows collapsed References too
    window.addEventListener("beforeprint", () => {
        document.querySelectorAll("details.references:not(.cite):not([open])").forEach((d) => {
            d.open = true;
            d.dataset.printOpened = "";
        });
    });
    window.addEventListener("afterprint", () => {
        document.querySelectorAll("details.references[data-print-opened]").forEach((d) => {
            d.open = false;
            delete d.dataset.printOpened;
        });
    });

    // Every post heading gets an id, so the TOC and section links can point at it
    const tocRoot = document.querySelector("[data-toc]");
    const headings = tocRoot
        ? Array.from(tocRoot.querySelectorAll(tocRoot.dataset.toc || "h2, h3"))
            .filter((h) => !h.closest(".post-header, .post-footer, [data-toc-skip]"))
        : [];
    const used = new Set();
    headings.forEach((h, i) => {
        if (h.id) { used.add(h.id); return; }
        let id = h.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || `section-${i}`;
        while (used.has(id)) id += "-" + i;
        used.add(id);
        h.id = id;
    });

    // A # beside each prose heading links to that section and copies the link
    headings.forEach((h) => { h.dataset.label = h.textContent.trim(); });
    headings.filter((h) => h.closest(".prose")).forEach((h) => {
        const a = document.createElement("a");
        a.className = "heading-anchor";
        a.href = "#" + h.id;
        a.textContent = "#";
        a.setAttribute("aria-label", "Link to this section");
        a.addEventListener("click", () => {
            const link = window.location.href.split("#")[0] + "#" + h.id;
            navigator.clipboard?.writeText(link).then(() => {
                a.classList.add("is-copied");
                setTimeout(() => a.classList.remove("is-copied"), 1500);
            });
        });
        h.appendChild(a);
    });

    // Floating table of contents with scroll-spy (wide screens only)
    if (tocRoot && window.innerWidth >= 1200) {
        if (headings.length >= 3) {

            const nav = document.createElement("nav");
            nav.className = "toc";
            nav.setAttribute("aria-label", "On this page");
            nav.innerHTML = '<p class="toc__heading">On this page</p>';
            const list = document.createElement("ul");
            let lastTopItem = null;
            let subList = null;
            const topTag = headings[0].tagName;

            headings.forEach((h) => {
                const li = document.createElement("li");
                const a = document.createElement("a");
                a.className = "toc__link";
                a.href = "#" + h.id;
                a.textContent = h.dataset.label;
                li.appendChild(a);
                if (h.tagName !== topTag && lastTopItem) {
                    if (!subList) {
                        subList = document.createElement("ul");
                        lastTopItem.appendChild(subList);
                    }
                    subList.appendChild(li);
                } else {
                    list.appendChild(li);
                    lastTopItem = li;
                    subList = null;
                }
            });
            nav.appendChild(list);
            document.body.appendChild(nav);

            const links = Array.from(nav.querySelectorAll(".toc__link"));
            const spy = () => {
                let current = headings[0].id;
                for (const h of headings) {
                    if (h.getBoundingClientRect().top <= 110) current = h.id;
                }
                links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + current));
            };
            window.addEventListener("scroll", spy, { passive: true });
            spy();
        }
    }
});

// Mind maps: a ```markmap block (an outline of headings and bullets) becomes an
// interactive map. Works in posts and in password-protected pages, where it is
// drawn only after unlocking. d3 and markmap are hosted here (src/vendor/markmap/)
// and loaded only on pages that have a map.
//
// Inline, the page keeps scrolling normally: Ctrl/Cmd + scroll zooms, drag moves
// the map, and on phones a swipe scrolls the page. Full screen hands every
// gesture to the map. A node can link to a section: [Topic](#topic).
(function () {
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const okUrl = (u, img) => (img ? /^(data:image\/|https:|\/)/i : /^(https?:|\/|#)/i).test(u);
    const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = () => window.matchMedia && matchMedia("(pointer: coarse)").matches;

    // Small, safe inline Markdown: code, links, images, bold, italic, strike
    function inline(s) {
        const codes = [];
        s = s.replace(/`([^`]+)`/g, (_, c) => "\u0000" + (codes.push(c) - 1) + "\u0000");
        s = esc(s);
        // URLs may hold one level of brackets, like Wikipedia's Foo_(bar)
        s = s.replace(/!\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, (m, a, u) => okUrl(u, true) ? `<img src="${u}" alt="${a}">` : a);
        s = s.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, (m, t, u) => okUrl(u) ? `<a href="${u}"${/^https?:/i.test(u) ? ' target="_blank" rel="noopener"' : ""}>${t}</a>` : t);
        s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/__(.+?)__/g, "<strong>$1</strong>");
        s = s.replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, "$1<em>$2</em>");
        s = s.replace(/~~(.+?)~~/g, "<del>$1</del>");
        return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
    }

    // Headings set the level; bullets nest under the last heading by indent.
    // A plain line continues the node above it. "<!-- fold -->" starts a branch closed.
    function parse(text) {
        const root = { content: "", children: [], lvl: -1 };
        const stack = [root];
        let base = 0, last = null;
        for (const raw of String(text).replace(/\r/g, "").split("\n")) {
            if (!raw.trim()) continue;
            let m, lvl, txt;
            if ((m = raw.match(/^\s{0,3}(#{1,6})\s+(.*)$/))) { base = m[1].length; lvl = base * 1000; txt = m[2]; }
            else if ((m = raw.match(/^([ \t]*)(?:[-*+]|\d+[.)])\s+(.*)$/))) { lvl = base * 1000 + 1 + m[1].replace(/\t/g, "    ").length; txt = m[2]; }
            else { if (last) last.content += "<br>" + inline(raw.trim()); continue; }
            let fold = 0;
            txt = txt.replace(/\s*<!--\s*(?:markmap:\s*)?fold\s*-->\s*/i, () => { fold = 1; return ""; });
            txt = txt.replace(/^\[ \]\s+/, "\u2610 ").replace(/^\[[xX]\]\s+/, "\u2611 ");
            if (!txt.trim()) continue;
            while (stack.length > 1 && stack[stack.length - 1].lvl >= lvl) stack.pop();
            const node = { content: inline(txt.trim()), children: [], lvl };
            if (fold) node.payload = { fold: 1 };
            stack[stack.length - 1].children.push(node);
            stack.push(node);
            last = node;
        }
        if (!root.children.length) return null;
        if (root.children.length === 1) return root.children[0];
        root.content = "Overview";
        return root;
    }

    let loading = null;
    function load() {
        if (window.markmap && window.markmap.Markmap) return Promise.resolve(window.markmap);
        const add = (src) => new Promise((ok, bad) => {
            const s = document.createElement("script");
            s.src = src;
            s.onload = ok;
            s.onerror = () => bad(new Error("Could not load " + src));
            document.head.appendChild(s);
        });
        return loading || (loading = (window.d3 ? Promise.resolve() : add("/vendor/markmap/d3.min.js"))
            .then(() => add("/vendor/markmap/markmap-view.js"))
            .then(() => window.markmap)
            .catch((e) => { loading = null; throw e; }));
    }

    function walk(n, fn, depth = 0) { fn(n, depth); (n.children || []).forEach((c) => walk(c, fn, depth + 1)); }
    // Leaves showing at the start, to size the map to its content
    function visibleLeaves(n, depth, maxDepth) {
        const open = n.children && n.children.length && !(n.payload && n.payload.fold) && (maxDepth < 0 || depth < maxDepth);
        return open ? n.children.reduce((s, c) => s + visibleLeaves(c, depth + 1, maxDepth), 0) : 1;
    }

    // Only one map can fill the window at a time
    let filled = null;
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && filled) filled(); });

    async function render(scope) {
        const blocks = [...(scope || document).querySelectorAll("pre > code.language-markmap")];
        if (!blocks.length) return;
        let lib;
        try { lib = await load(); } catch (e) { return; } // the outline stays readable as text
        for (const code of blocks) {
            const pre = code.parentElement;
            if (!pre || !pre.isConnected) continue;
            const data = parse(code.textContent);
            if (!data) continue; // empty: leave the block as it is
            let count = 0;
            walk(data, () => count++);
            const expandLevel = count > 80 ? 3 : -1; // everything open for review, unless huge

            const fig = document.createElement("figure");
            fig.className = "mindmap";
            const hint = coarse() ? "Tap a dot to open or close. Full screen to move and zoom." : "Drag to move. Ctrl + scroll to zoom. Click a dot to open or close.";
            fig.innerHTML = '<div class="mindmap__bar"><span class="mindmap__hint">' + hint + '</span><span class="mindmap__btns" role="toolbar" aria-label="Mind map controls">' +
                '<button type="button" data-act="fit">Fit</button>' +
                '<button type="button" data-act="expand">Expand all</button>' +
                '<button type="button" data-act="collapse">Collapse</button>' +
                '<button type="button" data-act="full" aria-pressed="false">Full screen</button></span></div>' +
                '<div class="mindmap__scroll"><svg class="mindmap__svg" role="img"></svg></div>';
            const sr = document.createElement("div");
            sr.className = "sr-only";
            sr.textContent = code.textContent; // screen readers get the outline as text
            fig.appendChild(sr);
            pre.replaceWith(fig);

            const svg = fig.querySelector("svg");
            const tmp = document.createElement("div");
            tmp.innerHTML = data.content;
            svg.setAttribute("aria-label", "Mind map: " + tmp.textContent.trim());
            // First guess at the height, from the leaves showing
            const fitHeight = () => Math.round(Math.max(220, Math.min(visibleLeaves(data, 0, expandLevel) * 30 + 70, Math.min(620, window.innerHeight * 0.72))));
            svg.style.height = fitHeight() + "px";
            const scroller = fig.querySelector(".mindmap__scroll");

            const mm = lib.Markmap.create(svg, { initialExpandLevel: expandLevel, duration: reduced() ? 0 : 300, maxWidth: 300, paddingX: 10, spacingVertical: 8, zoom: true, pan: false, fitRatio: 0.92 });
            // Then size it to what was drawn: text stays readable (at least 80% on
            // narrow screens, where the map scrolls sideways instead of shrinking)
            // and the box is as tall as the map, within most of the screen
            // Measured from markmap's layout (ready at once), never from the
            // drawing, which is still animating; nothing here waits on an animation
            const size = () => {
                svg.style.width = "100%";
                const { x1, y1, x2, y2 } = mm.state.rect || {};
                const w = x2 - x1, h = y2 - y1;
                if (w > 0 && h > 0) {
                    const cw = scroller.clientWidth;
                    const ratio = 0.92; // markmap's fitRatio
                    let scale = Math.min(1, (cw * ratio) / w);
                    const min = cw < 600 ? 0.8 : 0.6;
                    if (scale < min) { scale = min; svg.style.width = Math.ceil((w * scale) / ratio) + "px"; }
                    svg.style.height = Math.round(Math.max(200, Math.min((h * scale) / ratio + 16, Math.min(620, window.innerHeight * 0.72)))) + "px";
                }
                mm.fit();
                scroller.scrollLeft = 0;
            };
            // Layout finishes a moment after setData starts: wait for it (capped, so
            // a paused tab can't hang this), then size; retry while it's still empty
            const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
            await Promise.race([mm.setData(data).catch(() => {}), pause((reduced() ? 0 : 300) + 400)]);
            for (let i = 0; i < 6; i++) {
                const { x1, x2 } = mm.state.rect || {};
                if (x2 - x1 > 40) break;
                await pause(120);
            }
            size();
            const isFull = () => fig.classList.contains("is-full") || document.fullscreenElement === fig;
            // d3 reads the size from width="100%", which throws once the map is
            // removed (locking again) mid-animation; measure it safely instead
            mm.zoom.extent(() => {
                const r = svg.getBoundingClientRect();
                return [[0, 0], [Math.max(1, r.width), Math.max(1, r.height)]];
            });
            mm.zoom.filter((e) => {
                if (e.button) return false;
                if (isFull()) return true;
                if (e.type === "wheel") return e.ctrlKey || e.metaKey; // plain scroll moves the page
                if (e.type.startsWith("touch")) return false; // a swipe scrolls the page
                return !e.ctrlKey;
            });

            const setFold = async (fold) => {
                walk(mm.state.data, (n, d) => {
                    if (!n.children || !n.children.length) return;
                    n.payload = { ...(n.payload || {}), fold: fold && d >= 1 ? 1 : 0 };
                });
                await mm.renderData();
                if (svg.isConnected) await mm.fit();
            };
            const btnFull = fig.querySelector('[data-act="full"]');
            const sync = () => {
                const on = isFull();
                btnFull.setAttribute("aria-pressed", String(on));
                btnFull.textContent = on ? "Exit full screen" : "Full screen";
                fig.querySelector(".mindmap__hint").textContent = on ? (coarse() ? "Drag to move, pinch to zoom. Tap a dot to open or close." : "Drag to move, scroll to zoom. Esc to exit.") : hint;
                setTimeout(() => { if (svg.isConnected) mm.fit(); }, 80);
            };
            // Fill the window: the fallback where element full screen is missing
            // (iPhone) or refused
            const fill = (on) => {
                fig.classList.toggle("is-full", on);
                document.documentElement.classList.toggle("mindmap-open", on);
                filled = on ? () => fill(false) : null;
                if (!on) setTimeout(() => { if (svg.isConnected) size(); }, 100);
                sync();
                if (on) btnFull.focus();
            };
            const exitFull = () => {
                if (fig.classList.contains("is-full")) fill(false);
                else if (document.fullscreenElement === fig) return document.exitFullscreen().catch(() => {});
                return Promise.resolve();
            };
            fig.addEventListener("click", (e) => {
                // A link to a section leaves full screen first, so the section is visible
                const a = e.target.closest("a[href^='#']");
                if (a && isFull()) {
                    e.preventDefault();
                    exitFull().then(() => setTimeout(() => { location.hash = a.getAttribute("href"); }, 120));
                    return;
                }
                const btn = e.target.closest("button[data-act]");
                if (!btn) return;
                const act = btn.dataset.act;
                if (act === "fit") mm.fit();
                else if (act === "expand") setFold(false);
                else if (act === "collapse") setFold(true);
                else if (act === "full") {
                    if (isFull()) exitFull();
                    else if (fig.requestFullscreen && document.fullscreenEnabled) fig.requestFullscreen().catch(() => fill(true));
                    else fill(true);
                }
            });
            document.addEventListener("fullscreenchange", () => {
                if (document.fullscreenElement === fig || fig.dataset.wasFull) {
                    if (document.fullscreenElement === fig) fig.dataset.wasFull = "1"; else { delete fig.dataset.wasFull; setTimeout(() => { if (svg.isConnected) size(); }, 100); }
                    sync();
                }
            });
        }
    }

    window.__renderMindmaps = render;
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => render(document));
    else render(document);
})();

// Password-protected pages (scripts/protect.cjs): the page holds only encrypted
// text. The password derives a key in the browser (PBKDF2 + AES-GCM) and the
// decrypted HTML is shown here. Nothing is sent anywhere.
(function () {
    const root = document.querySelector("[data-locked]");
    if (!root) return;
    const form = root.querySelector("[data-locked-form]");
    const input = form.querySelector("input");
    const err = root.querySelector("[data-locked-error]");
    const out = root.querySelector("[data-locked-content]");
    const lock = root.querySelector("[data-locked-lock]");
    const submit = form.querySelector('button[type="submit"]');
    let payload = null;
    try {
        const p = JSON.parse(root.querySelector("[data-locked-payload]").textContent);
        // Only the format scripts/protect.cjs writes, with sane bounds
        if (p && p.v === 1 && Number.isInteger(p.i) && p.i >= 100000 && p.i <= 10000000 && [p.s, p.iv, p.ct].every((x) => typeof x === "string" && /^[A-Za-z0-9+/]+=*$/.test(x))) payload = p;
    } catch (e) { payload = null; }
    const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const fail = (msg) => { err.textContent = msg; err.hidden = false; };
    let busy = false;

    // Show or hide the password: long generated ones are easier to check
    const eye = document.createElement("button");
    eye.type = "button";
    eye.className = "locked__eye";
    eye.setAttribute("aria-controls", input.id);
    const setEye = (show) => {
        input.type = show ? "text" : "password";
        eye.textContent = show ? "Hide" : "Show";
        eye.setAttribute("aria-pressed", String(show));
        eye.setAttribute("aria-label", show ? "Hide password" : "Show password");
    };
    setEye(false);
    eye.addEventListener("click", () => { setEye(input.type === "password"); input.focus(); });
    const field = document.createElement("span");
    field.className = "locked__field";
    input.replaceWith(field);
    field.append(input, eye);

    // A second Lock button beside the title, for long pages
    const topLock = document.createElement("button");
    topLock.type = "button";
    topLock.className = "btn btn-ghost locked__toplock";
    topLock.textContent = "Lock";
    topLock.hidden = true;
    (root.querySelector(".page-header .eyebrow") || root.querySelector(".page-header")).appendChild(topLock);

    // Remembering: the page's decryption key (never the password) is kept for
    // this page only. Always for the open tab (sessionStorage: reloads and
    // coming back don't ask again, closing the tab forgets); for 30 days on this
    // device only if ticked (localStorage). Lock forgets both.
    const DAYS = 30;
    const store = payload ? "locked-key:" + payload.s : "";
    const remember = document.createElement("label");
    remember.className = "locked__remember";
    remember.innerHTML = '<input type="checkbox"> Keep unlocked on this device for ' + DAYS + " days";
    const keep = remember.querySelector("input");
    (form.querySelector(".locked__hint") || form.querySelector(".locked__row")).after(remember);
    const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
    const safe = (fn) => { try { return fn(); } catch (e) { return null; } }; // storage can be blocked
    const forget = () => { safe(() => sessionStorage.removeItem(store)); safe(() => localStorage.removeItem(store)); };
    const saveKey = async (key, longTerm) => {
        if (!store) return;
        const raw = toB64(await crypto.subtle.exportKey("raw", key));
        safe(() => sessionStorage.setItem(store, raw));
        if (longTerm) safe(() => localStorage.setItem(store, JSON.stringify({ k: raw, exp: Date.now() + DAYS * 864e5 })));
        else safe(() => localStorage.removeItem(store));
    };
    const savedKey = () => {
        if (!store) return null;
        const s = safe(() => sessionStorage.getItem(store));
        if (s) return s;
        const l = safe(() => JSON.parse(localStorage.getItem(store) || "null"));
        if (l && l.k && l.exp > Date.now()) return l.k;
        if (l) safe(() => localStorage.removeItem(store)); // expired
        return null;
    };

    // Desktop: ready to type. Phones: no keyboard popping up uninvited
    if (window.matchMedia && matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true });

    const slug = (t, i) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "section-" + i;
    function enhance() {
        // Headings get ids (same rule as posts), so [Topic](#topic) links and
        // shared #section links work, plus the # copy-link button
        const used = new Set();
        out.querySelectorAll("h1, h2, h3, h4").forEach((h, i) => {
            let id = h.id || slug(h.textContent, i);
            while (used.has(id) || (document.getElementById(id) && document.getElementById(id) !== h)) id += "-" + i;
            used.add(id);
            h.id = id;
            const a = document.createElement("a");
            a.className = "heading-anchor";
            a.href = "#" + id;
            a.textContent = "#";
            a.setAttribute("aria-label", "Link to this section");
            a.addEventListener("click", () => {
                navigator.clipboard?.writeText(location.href.split("#")[0] + "#" + id).then(() => {
                    a.classList.add("is-copied");
                    setTimeout(() => a.classList.remove("is-copied"), 1500);
                });
            });
            h.appendChild(a);
        });
        // Copy buttons, long-code collapse and image zoom, as in posts
        if (window.__enhanceProse) window.__enhanceProse(root);
        // Revise questions: open or close every answer at once
        const ds = [...out.querySelectorAll("details")];
        if (ds.length >= 2) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "btn btn-ghost locked__answers";
            const label = () => { b.textContent = ds.every((d) => d.open) ? "Hide all answers" : "Show all answers"; };
            label();
            b.addEventListener("click", () => { const open = !ds.every((d) => d.open); ds.forEach((d) => { d.open = open; }); label(); });
            ds.forEach((d) => d.addEventListener("toggle", label));
            ds[0].before(b);
        }
        // Mind maps, then a #section link from the address bar (now that it exists)
        Promise.resolve(window.__renderMindmaps ? window.__renderMindmaps(out) : null).then(() => {
            const id = decodeURIComponent(location.hash.slice(1));
            const t = id && document.getElementById(id);
            if (t && out.contains(t)) t.scrollIntoView();
        });
    }

    function show(plain) {
        out.innerHTML = new TextDecoder().decode(plain);
        out.hidden = false;
        lock.hidden = false;
        topLock.hidden = false;
        form.hidden = true;
        input.value = "";
        setEye(false);
        enhance();
    }

    // Unlock with a remembered key, if there is one. A key that no longer
    // fits (the page was re-encrypted) is dropped and the form shows
    async function resume() {
        const k = savedKey();
        if (!k || !payload || !out.hidden || !window.crypto || !crypto.subtle) return;
        root.classList.add("is-resuming");
        try {
            const key = await crypto.subtle.importKey("raw", b64(k), "AES-GCM", false, ["decrypt"]);
            show(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(payload.iv) }, key, b64(payload.ct)));
        } catch (e) {
            forget();
        }
        root.classList.remove("is-resuming");
    }

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (busy) return;
        err.hidden = true;
        if (!payload) return fail("This page is damaged and can't be unlocked.");
        if (!window.isSecureContext || !window.crypto || !crypto.subtle) return fail("This browser can't unlock the page. Open it over https in a current browser.");
        // Same rules as protect.cjs: Unicode normalised, no stray spaces from mobile keyboards
        const pw = input.value.normalize("NFC").trim();
        if (!pw) return fail("Type the password.");
        busy = true;
        submit.disabled = true;
        form.setAttribute("aria-busy", "true");
        submit.textContent = "Unlocking...";
        try {
            const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
            // Extractable only so it can be remembered (see saveKey)
            const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(payload.s), iterations: payload.i, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, true, ["decrypt"]);
            const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(payload.iv) }, key, b64(payload.ct));
            show(plain);
            await saveKey(key, keep.checked).catch(() => {});
            if (!location.hash) out.focus({ preventScroll: true });
        } catch (x) {
            fail("Wrong password.");
            input.select();
        }
        busy = false;
        submit.disabled = false;
        form.removeAttribute("aria-busy");
        submit.textContent = "Unlock";
    });

    const relock = () => {
        if (document.fullscreenElement && out.contains(document.fullscreenElement)) document.exitFullscreen().catch(() => {});
        document.documentElement.classList.remove("mindmap-open");
        document.querySelectorAll(".img-zoom").forEach((o) => o.remove());
        out.innerHTML = "";
        out.hidden = true;
        lock.hidden = true;
        topLock.hidden = true;
        form.hidden = false;
        input.value = "";
        setEye(false);
    };
    // Lock = lock now and forget this page (and its group) on this device,
    // in every open tab: the short-lived "locked-lock:" entry tells the others
    const lockNow = () => {
        forget();
        keep.checked = false;
        relock();
        if (store) safe(() => { localStorage.setItem("locked-lock:" + payload.s, String(Date.now())); localStorage.removeItem("locked-lock:" + payload.s); });
        window.scrollTo(0, 0);
        input.focus();
    };
    window.addEventListener("storage", (e) => {
        if (!store) return;
        if (e.key === "locked-lock:" + payload.s && e.newValue) {
            safe(() => sessionStorage.removeItem(store));
            relock();
        } else if (e.key === store && e.newValue && out.hidden) {
            resume(); // another tab kept the group unlocked for 30 days
        }
    });
    // Keys past their 30 days, from any page, are removed
    safe(() => Object.keys(localStorage).filter((k) => k.startsWith("locked-key:")).forEach((k) => {
        const v = safe(() => JSON.parse(localStorage.getItem(k)));
        if (!v || !(v.exp > Date.now())) localStorage.removeItem(k);
    }));
    lock.querySelector("button").addEventListener("click", lockNow);
    topLock.addEventListener("click", lockNow);
    // Don't leave the unlocked page in the back/forward cache; coming back
    // resumes from the remembered key instead
    window.addEventListener("pagehide", relock);
    window.addEventListener("pageshow", (e) => { if (e.persisted) resume(); });
    resume();
})();
