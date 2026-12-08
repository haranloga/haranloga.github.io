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
            if (!box.isConnected) return;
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

// Library dashboard (/locked/, built by scripts/protect.cjs): the notebooks
// list arrives as JSON inside the decrypted page and is drawn here. Pins,
// filters and "last opened" times stay in this browser (localStorage).
(function () {
    const safe = (fn) => { try { return fn(); } catch (e) { return null; } };
    const load = (k, d) => { const v = safe(() => JSON.parse(localStorage.getItem(k) || "null")); return v && typeof v === "object" ? v : d; };
    const save = (k, v) => safe(() => localStorage.setItem(k, JSON.stringify(v)));
    const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    // Shelf colours: distinct hues from a fixed set. The library hands them
    // out in shelf order and remembers them, so notebook pages match
    const PALETTE = [255, 150, 35, 305, 195, 0, 85, 275, 120, 220];
    const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
    const hue = (s) => { const m = load("library-hues", {}); return Number.isInteger(m[s]) ? m[s] : PALETTE[hash(s) % PALETTE.length]; };
    const STATUS = { planned: "Planned", "in-progress": "In progress", done: "Done", paused: "Paused" };
    const DUE_DAYS = 14;
    const okSlug = (s) => typeof s === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
    const okUrl = (s) => typeof s === "string" && /^https:\/\/[^\s<>"]+$/.test(s);
    const rel = (t) => {
        if (!t) return "";
        const d = (Date.now() - t) / 864e5;
        if (!(d >= 0)) return "just now";
        if (d < 1 / 24) return "just now";
        if (d < 1) return Math.round(d * 24) + "h ago";
        if (d < 2) return "yesterday";
        if (d < 14) return Math.round(d) + " days ago";
        if (d < 60) return Math.round(d / 7) + " weeks ago";
        return new Date(t).toLocaleDateString(undefined, { month: "short", year: "numeric" });
    };
    const initials = (t) => (String(t).match(/[A-Za-z0-9]+/g) || ["?"]).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
    const visits = () => load("library-visits", {});
    const isDue = (n, v) => n.status === "done" && !((v[n.slug] || 0) > Date.now() - DUE_DAYS * 864e5);

    // Notebook pages call this: remember when it was opened
    window.__libraryVisit = (slug) => {
        if (!okSlug(slug)) return;
        const v = visits();
        v[slug] = Date.now();
        const keep = Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, 200);
        save("library-visits", Object.fromEntries(keep));
    };
    window.__libraryHue = hue;
    window.__libraryStatus = STATUS;

    // Highlight query words in text, escaping everything else
    function mark(text, terms) {
        const low = text.toLowerCase();
        const ranges = [];
        terms.forEach((t) => { let i = low.indexOf(t); while (t && i >= 0) { ranges.push([i, i + t.length]); i = low.indexOf(t, i + t.length); } });
        ranges.sort((a, b) => a[0] - b[0]);
        let out = "", at = 0;
        for (const [a, b] of ranges) {
            if (b <= at) continue;
            const s = Math.max(a, at);
            out += esc(text.slice(at, s)) + "<mark>" + esc(text.slice(s, b)) + "</mark>";
            at = b;
        }
        return out + esc(text.slice(at));
    }
    function snippet(text, terms) {
        const low = text.toLowerCase();
        const pos = Math.min(...terms.map((t) => { const i = low.indexOf(t); return i < 0 ? Infinity : i; }));
        if (!isFinite(pos)) return text.slice(0, 140) + (text.length > 140 ? "…" : "");
        const s = Math.max(0, pos - 50);
        return (s ? "…" : "") + text.slice(s, s + 160) + (s + 160 < text.length ? "…" : "");
    }

    const ICON = {
        search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
        pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17v5"/><path d="M9 3h6l-1 6 4 4H6l4-4z"/></svg>',
        grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
        list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg>',
        graph: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="8" r="2.5"/><circle cx="9" cy="18" r="2.5"/><path d="M8.3 7.1l7.4 0.8M7 8.3l1.4 7.4M16.4 10l-5.6 6.2"/></svg>',
        book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5A2.5 2.5 0 0 0 4 21.5"/><path d="M8 7h8"/></svg>',
    };

    // Knowledge graph (library "Graph" layout), in the spirit of Obsidian's
    // graph view: a force layout of notebooks, their topics, tags and the
    // links between notebooks. Canvas for speed; d3 (already vendored for
    // mind maps) does the forces, zoom and drag. Colours follow the shelves.
    let d3Loading = null;
    const loadD3 = () => window.d3 && window.d3.forceSimulation ? Promise.resolve(window.d3) : (d3Loading || (d3Loading = new Promise((ok, bad) => {
        const s = document.createElement("script");
        s.src = "/vendor/markmap/d3.min.js";
        s.onload = () => ok(window.d3);
        s.onerror = () => { d3Loading = null; bad(new Error("Could not load the graph library")); };
        document.head.appendChild(s);
    })));

    function makeGraph(box, href) {
        const coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
        const reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
        const show = Object.assign({ topics: true, tags: true, shelves: false }, load("library-graph", {}));
        box.innerHTML = `<div class="lib-graph__bar">
<label class="lib-graph__find">${ICON.search}<input type="search" placeholder="Highlight in graph" aria-label="Highlight nodes in the graph" autocomplete="off" spellcheck="false"></label>
<div class="lib-graph__toggles" role="group" aria-label="Show in graph">
<button type="button" data-show="topics">Topics</button><button type="button" data-show="tags">Tags</button><button type="button" data-show="shelves">Shelves</button>
</div>
<div class="lib-graph__btns"><button type="button" data-g="fit">Fit</button><button type="button" data-g="full">Full screen</button></div>
</div>
<div class="lib-graph__stage">
<canvas class="lib-graph__canvas" role="img" tabindex="0"></canvas>
<p class="lib-graph__hint">${coarse ? "Tap a node to select it. Pinch to zoom." : "Drag nodes or the background. Ctrl + scroll to zoom. Click a node to select, double-click to open."}</p>
<div class="lib-graph__legend" aria-hidden="true"></div>
<div class="lib-graph__card" hidden></div>
<p class="lib-graph__status" role="status"></p>
</div>`;
        const stage = box.querySelector(".lib-graph__stage");
        const canvas = box.querySelector("canvas");
        const ctx = canvas.getContext("2d");
        const card = box.querySelector(".lib-graph__card");
        const legend = box.querySelector(".lib-graph__legend");
        const find = box.querySelector(".lib-graph__find input");
        const status = box.querySelector(".lib-graph__status");
        const fullBtn = box.querySelector('[data-g="full"]');
        let d3 = null, sim = null, zoomer = null;
        let list = [], nodes = [], links = [], byId = new Map(), adj = new Map();
        let t = { x: 0, y: 0, k: 1 };
        let w = 0, h = 0, dpr = 1;
        let hover = null, selected = null, focus = null, autoFit = true, dragging = false, paused = false;
        const pos = new Map(); // positions kept across rebuilds, so the graph doesn't jump
        let matches = null;

        // Canvas colours: oklch where the browser takes it, else hsl
        ctx.fillStyle = "#000";
        ctx.fillStyle = "oklch(0.6 0.1 200)";
        const oklch = ctx.fillStyle !== "#000000";
        const tint = (hu, a) => {
            const dark = document.documentElement.dataset.theme === "dark";
            return oklch ? `oklch(${dark ? 0.78 : 0.56} ${dark ? 0.12 : 0.15} ${hu} / ${a})` : `hsla(${hu}, 60%, ${dark ? 68 : 44}%, ${a})`;
        };
        const cssVar = (n) => getComputedStyle(box).getPropertyValue(n).trim() || "#888";

        function setStatus(msg) { status.textContent = msg; }

        function build() {
            nodes.forEach((d) => pos.set(d.id, { x: d.x, y: d.y }));
            const map = new Map();
            const ls = [];
            const seen = new Set();
            const add = (id, o) => { if (!map.has(id)) map.set(id, Object.assign({ id }, o)); return map.get(id); };
            const edge = (a, b, kind) => {
                if (a === b || !map.has(a) || !map.has(b)) return;
                const k = a < b ? a + "|" + b : b + "|" + a;
                if (seen.has(k)) return;
                seen.add(k);
                ls.push({ source: a, target: b, kind });
            };
            list.forEach((n) => {
                const nid = "n:" + n.slug, hu = hue(n.shelf);
                add(nid, { type: "notebook", label: n.title, hue: hu, href: href(n), nb: n });
                if (show.shelves) { add("s:" + n.shelf, { type: "shelf", label: n.shelf, hue: hu }); edge(nid, "s:" + n.shelf, "shelf"); }
                // Books: chapters hang off the book, topics off their chapter
                n.chapters.forEach((c, i) => { const id = "c:" + n.slug + "/" + c.slug; add(id, { type: "chapter", label: (i + 1) + ". " + c.title, hue: hu, href: href(n, "", c.slug), nb: n }); edge(nid, id, "topic"); });
                if (show.topics) n.topics.forEach((tp) => {
                    const id = "t:" + n.slug + (tp.ch ? "/" + tp.ch : "") + "#" + tp.id;
                    add(id, { type: "topic", label: tp.title, hue: hu, href: href(n, tp.id, tp.ch), nb: n });
                    edge(tp.ch ? "c:" + n.slug + "/" + tp.ch : nid, id, "topic");
                });
                if (show.tags) n.tags.forEach((g) => { add("g:" + g, { type: "tag", label: "#" + g, tag: g }); edge(nid, "g:" + g, "tag"); });
            });
            list.forEach((n) => n.links.forEach((l) => {
                const from = l.from && map.has("t:" + n.slug + "#" + l.from) ? "t:" + n.slug + "#" + l.from : "n:" + n.slug;
                const tt = "t:" + l.to + (l.ch ? "/" + l.ch : "") + "#" + l.id, tc = "c:" + l.to + "/" + l.ch;
                const to = l.id && map.has(tt) ? tt : l.ch && map.has(tc) ? tc : "n:" + l.to;
                edge(from, to, "link");
            }));
            // Neighbours, for highlighting and the local graph
            const nb = new Map([...map.keys()].map((k) => [k, new Set()]));
            ls.forEach((l) => { nb.get(l.source).add(l.target); nb.get(l.target).add(l.source); });
            // Local graph: the focused node and everything within two steps
            let keep = null;
            if (focus && map.has(focus)) {
                keep = new Set([focus]);
                let ring = [focus];
                for (let depth = 0; depth < 2; depth++) {
                    const next = [];
                    ring.forEach((id) => nb.get(id).forEach((x) => { if (!keep.has(x)) { keep.add(x); next.push(x); } }));
                    ring = next;
                }
            } else focus = null;
            nodes = [...map.values()].filter((d) => !keep || keep.has(d.id));
            links = ls.filter((l) => !keep || (keep.has(l.source) && keep.has(l.target)));
            byId = new Map(nodes.map((d) => [d.id, d]));
            adj = new Map(nodes.map((d) => [d.id, new Set()]));
            links.forEach((l) => { adj.get(l.source).add(l.target); adj.get(l.target).add(l.source); });
            // Size by connections, like Obsidian
            nodes.forEach((d, i) => {
                const deg = adj.get(d.id).size;
                d.r = d.type === "notebook" ? 7 + Math.min(9, Math.sqrt(deg) * 1.6) : d.type === "shelf" ? 11 : d.type === "chapter" ? 5.5 : d.type === "tag" ? 4 + Math.min(5, deg) : 3.5;
                const p = pos.get(d.id);
                if (p && isFinite(p.x)) { d.x = p.x; d.y = p.y; return; }
                // New node: next to a placed neighbour, else on a spiral
                const near = [...adj.get(d.id)].map((x) => pos.get(x)).find((q) => q && isFinite(q.x));
                const a = i * 2.39996, rr = near ? 30 : 12 * Math.sqrt(i + 1);
                d.x = (near ? near.x : 0) + rr * Math.cos(a);
                d.y = (near ? near.y : 0) + rr * Math.sin(a);
            });
            if (selected && !byId.has(selected.id)) selected = null;
            if (selected) selected = byId.get(selected.id);
            hover = null;
            runMatches();
            legendHtml();
            canvas.setAttribute("aria-label", `Knowledge graph: ${list.length} notebook${list.length === 1 ? "" : "s"}, ${nodes.length} nodes, ${links.length} connections${focus ? ", focused on " + byId.get(focus).label : ""}. Use the grid or list layout for a text version.`);
            simulate();
            showCard();
        }

        function simulate() {
            if (sim) sim.stop();
            sim = d3.forceSimulation(nodes)
                .force("link", d3.forceLink(links).id((d) => d.id)
                    .distance((l) => ({ topic: 32, tag: 60, shelf: 95, link: 85 })[l.kind])
                    .strength((l) => ({ topic: 0.9, tag: 0.4, shelf: 0.25, link: 0.45 })[l.kind]))
                .force("charge", d3.forceManyBody().strength((d) => d.type === "notebook" ? -300 : d.type === "shelf" ? -420 : d.type === "tag" ? -90 : -60).distanceMax(520))
                .force("collide", d3.forceCollide((d) => d.r + 3))
                .force("x", d3.forceX(0).strength(0.045))
                .force("y", d3.forceY(0).strength(0.045))
                .on("tick", () => {
                    if (!canvas.isConnected) return sim.stop();
                    if (autoFit) fit(false);
                    draw();
                });
            if (reduced || paused) {
                sim.stop();
                for (let i = 0; i < 300; i++) sim.tick();
                if (autoFit) fit(false);
                draw();
            }
        }

        function resize() {
            const r = stage.getBoundingClientRect();
            if (!r.width) return;
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            w = r.width; h = r.height;
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            canvas.style.width = w + "px";
            canvas.style.height = h + "px";
            if (autoFit) fit(false);
            draw();
        }

        function fit(animate, only) {
            const set = only || nodes;
            if (!set.length || !w || !zoomer) return;
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
            set.forEach((d) => { x0 = Math.min(x0, d.x - d.r); y0 = Math.min(y0, d.y - d.r); x1 = Math.max(x1, d.x + d.r); y1 = Math.max(y1, d.y + d.r); });
            if (!isFinite(x0)) return;
            const pad = 48;
            const k = Math.max(0.15, Math.min(2.2, Math.min((w - pad * 2) / Math.max(1, x1 - x0), (h - pad * 2) / Math.max(1, y1 - y0))));
            const tr = d3.zoomIdentity.translate(w / 2 - k * (x0 + x1) / 2, h / 2 - k * (y0 + y1) / 2).scale(k);
            const sel = d3.select(canvas);
            if (animate && !reduced) sel.transition().duration(450).call(zoomer.transform, tr);
            else sel.call(zoomer.transform, tr);
        }

        function runMatches() {
            const q = find.value.trim().toLowerCase();
            matches = q ? new Set(nodes.filter((d) => d.label.toLowerCase().includes(q)).map((d) => d.id)) : null;
            find.setAttribute("aria-description", matches ? matches.size + " match" + (matches.size === 1 ? "" : "es") : "");
        }

        function draw() {
            if (!w || !canvas.isConnected) return;
            const fg = cssVar("--fg"), muted = cssVar("--fg-muted"), bg = cssVar("--bg-elev"), accent = cssVar("--accent");
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w, h);
            ctx.translate(t.x, t.y);
            ctx.scale(t.k, t.k);
            const focusNode = hover || selected;
            const lit = focusNode ? new Set([focusNode.id, ...adj.get(focusNode.id)]) : null;
            const dimmed = (id) => (lit && !lit.has(id)) || (matches && !matches.has(id) && !(lit && lit.has(id)));
            // Edges
            links.forEach((l) => {
                const a = l.source, b = l.target;
                const on = lit && (a.id === focusNode.id || b.id === focusNode.id);
                ctx.globalAlpha = on ? 0.95 : (dimmed(a.id) || dimmed(b.id)) ? 0.06 : l.kind === "link" ? 0.75 : l.kind === "tag" ? 0.4 : 0.55;
                ctx.strokeStyle = l.kind === "link" ? accent : on ? tint(focusNode.hue == null ? 250 : focusNode.hue, 1) : l.kind === "topic" && a.hue != null ? tint(a.hue, 0.6) : muted;
                ctx.lineWidth = (l.kind === "link" ? 1.6 : 1) / Math.max(0.6, Math.sqrt(t.k));
                ctx.setLineDash(l.kind === "tag" ? [3, 3] : []);
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
            });
            ctx.setLineDash([]);
            // Nodes
            nodes.forEach((d) => {
                ctx.globalAlpha = dimmed(d.id) ? 0.14 : 1;
                ctx.beginPath();
                ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
                if (d.type === "tag") {
                    ctx.fillStyle = bg; ctx.fill();
                    ctx.lineWidth = 1.5; ctx.strokeStyle = muted; ctx.stroke();
                } else if (d.type === "shelf") {
                    ctx.fillStyle = tint(d.hue, 0.18); ctx.fill();
                    ctx.lineWidth = 2; ctx.strokeStyle = tint(d.hue, 1); ctx.stroke();
                } else {
                    ctx.fillStyle = tint(d.hue, d.type === "topic" ? 0.75 : 1); ctx.fill();
                }
                if (d === selected || (matches && matches.has(d.id))) {
                    ctx.beginPath();
                    ctx.arc(d.x, d.y, d.r + 3.5, 0, Math.PI * 2);
                    ctx.lineWidth = 2 / t.k; ctx.strokeStyle = d === selected ? fg : accent; ctx.stroke();
                }
            });
            // Labels: notebooks once zoomed in a little, the rest closer up
            // or when highlighted, so the overview stays readable
            const fs = 12 / t.k;
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            nodes.forEach((d) => {
                const hot = (lit && lit.has(d.id)) || (matches && matches.has(d.id)) || d === selected;
                const need = d.type === "notebook" || d.type === "shelf" ? 0.45 : d.type === "chapter" ? 0.85 : 1.35;
                let a = hot ? 1 : Math.max(0, Math.min(1, (t.k - need) / 0.35));
                if (dimmed(d.id)) a = Math.min(a, 0.15);
                if (a <= 0.02) return;
                ctx.globalAlpha = a;
                ctx.font = `${d.type === "notebook" || d.type === "shelf" ? 600 : 400} ${fs}px Inter, system-ui, sans-serif`;
                const text = d.label.length > 42 ? d.label.slice(0, 40) + "…" : d.label;
                ctx.lineWidth = 3 / t.k;
                ctx.strokeStyle = bg;
                ctx.strokeText(text, d.x, d.y + d.r + 3 / t.k);
                ctx.fillStyle = d.type === "notebook" || hot ? fg : muted;
                ctx.fillText(text, d.x, d.y + d.r + 3 / t.k);
            });
            ctx.globalAlpha = 1;
        }

        function legendHtml() {
            const shelves = [...new Set(list.map((n) => n.shelf))];
            legend.innerHTML = shelves.map((s) => `<span><i style="--hue:${hue(s)}"></i>${esc(s)}</span>`).join("")
                + (show.tags ? '<span><i class="is-tag"></i>Tag</span>' : "")
                + (list.some((n) => n.links.length) ? '<span><i class="is-link"></i>Link</span>' : "");
        }

        function showCard() {
            const d = selected;
            if (!d) { card.hidden = true; return; }
            let kind = "", meta = "";
            const deg = adj.get(d.id).size;
            if (d.type === "notebook") {
                kind = d.nb.shelf + (d.nb.kind === "book" ? " · Book" : "");
                meta = `${STATUS[d.nb.status]} · ${d.nb.topics.length} topic${d.nb.topics.length === 1 ? "" : "s"} · ${deg} connection${deg === 1 ? "" : "s"}`;
            } else if (d.type === "chapter") { kind = "Chapter"; meta = "In " + d.nb.title; }
            else if (d.type === "topic") { kind = "Topic"; meta = "In " + d.nb.title; }
            else if (d.type === "tag") { kind = "Tag"; const c = [...adj.get(d.id)].filter((x) => x.startsWith("n:")).length; meta = c + " notebook" + (c === 1 ? "" : "s"); }
            else { kind = "Shelf"; meta = deg + " notebook" + (deg === 1 ? "" : "s"); }
            card.innerHTML = `<p class="lib-graph__kind"${d.hue != null ? ` style="--hue:${d.hue}"` : ""}>${esc(kind)}</p>
<p class="lib-graph__title">${esc(d.label)}</p>
<p class="lib-graph__meta">${esc(meta)}</p>
<p class="lib-graph__acts">${d.href ? `<a class="lib-graph__open" href="${d.href}">Open</a>` : ""}<button type="button" data-g="focus">${focus === d.id ? "Show all" : "Local graph"}</button><button type="button" data-g="close" aria-label="Close">×</button></p>`;
            card.hidden = false;
        }

        function select(d, center) {
            selected = d || null;
            showCard();
            if (d && center && zoomer) {
                const k = Math.max(t.k, 1.2);
                const tr = d3.zoomIdentity.translate(w / 2 - k * d.x, h / 2 - k * d.y).scale(k);
                autoFit = false;
                d3.select(canvas).transition().duration(reduced ? 0 : 400).call(zoomer.transform, tr);
            }
            draw();
        }

        function setFocus(id) {
            focus = id;
            autoFit = true;
            build();
            if (focus) setStatus("Local graph of " + byId.get(focus).label + ". Use Show all to go back.");
            else setStatus("Showing the whole library.");
        }

        function nodeAt(e) {
            const [px, py] = d3.pointer(e, canvas);
            const x = (px - t.x) / t.k, y = (py - t.y) / t.k;
            let best = null, bd = Infinity;
            nodes.forEach((d) => { const dd = Math.hypot(d.x - x, d.y - y); if (dd < bd) { bd = dd; best = d; } });
            return best && bd <= best.r + (coarse ? 14 : 6) / t.k ? best : null;
        }

        function wire() {
            const sel = d3.select(canvas);
            let moved = false;
            // Drag a node; a press on the background goes to zoom (pan)
            sel.call(d3.drag()
                .container(canvas)
                .subject((e) => nodeAt(e.sourceEvent || e))
                .on("start", (e) => { moved = false; dragging = true; if (!e.active && !reduced) sim.alphaTarget(0.25).restart(); e.subject.fx = e.subject.x; e.subject.fy = e.subject.y; })
                .on("drag", (e) => { moved = true; autoFit = false; e.subject.fx = (d3.pointer(e.sourceEvent, canvas)[0] - t.x) / t.k; e.subject.fy = (d3.pointer(e.sourceEvent, canvas)[1] - t.y) / t.k; if (reduced) { e.subject.x = e.subject.fx; e.subject.y = e.subject.fy; draw(); } })
                .on("end", (e) => { dragging = false; if (!e.active) sim.alphaTarget(0); e.subject.fx = null; e.subject.fy = null; if (!moved) select(e.subject === selected ? null : e.subject); }));
            zoomer = d3.zoom()
                .scaleExtent([0.15, 6])
                // Plain wheel scrolls the page; Ctrl/Cmd + wheel zooms. Full screen: any wheel
                .filter((e) => e.type === "wheel" ? (document.fullscreenElement === box || box.classList.contains("is-full") || e.ctrlKey || e.metaKey) : !e.button)
                .on("zoom", (e) => { t = e.transform; if (e.sourceEvent) autoFit = false; draw(); });
            sel.call(zoomer).on("dblclick.zoom", null);
            sel.on("click.select", (e) => { if (!e.defaultPrevented && !nodeAt(e)) select(null); });
            sel.on("dblclick.open", (e) => { const d = nodeAt(e); if (d && d.href) location.href = d.href; else if (d) setFocus(d.id); });
            sel.on("pointermove.hover", (e) => {
                if (dragging || e.pointerType === "touch") return;
                const d = nodeAt(e);
                if (d !== hover) { hover = d; canvas.style.cursor = d ? "pointer" : ""; draw(); }
            });
            sel.on("pointerleave.hover", () => { if (hover) { hover = null; draw(); } });
            canvas.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (focus) setFocus(null); else select(null); } });
        }

        box.addEventListener("click", (e) => {
            const b = e.target.closest("button");
            if (!b || !box.contains(b)) return;
            if (b.dataset.show) {
                show[b.dataset.show] = !show[b.dataset.show];
                save("library-graph", show);
                paint();
                autoFit = true;
                build();
            } else if (b.dataset.g === "fit") { autoFit = true; fit(true); }
            else if (b.dataset.g === "full") toggleFull();
            else if (b.dataset.g === "focus" && selected) setFocus(focus === selected.id ? null : selected.id);
            else if (b.dataset.g === "close") select(null);
        });
        find.addEventListener("input", () => { runMatches(); draw(); });
        find.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && matches && matches.size) {
                e.preventDefault();
                const first = nodes.filter((d) => matches.has(d.id)).sort((a, b) => (a.type === "notebook" ? 0 : 1) - (b.type === "notebook" ? 0 : 1))[0];
                select(first, true);
            } else if (e.key === "Escape") { find.value = ""; runMatches(); draw(); }
        });
        const paint = () => box.querySelectorAll("[data-show]").forEach((b) => b.setAttribute("aria-pressed", String(!!show[b.dataset.show])));
        paint();

        // Full screen, with a fallback that fills the window (iPhone Safari)
        function toggleFull() {
            const on = document.fullscreenElement === box || box.classList.contains("is-full");
            if (on) {
                if (document.fullscreenElement === box) document.exitFullscreen().catch(() => {});
                box.classList.remove("is-full");
                document.documentElement.classList.remove("mindmap-open");
            } else if (box.requestFullscreen && document.fullscreenEnabled) {
                box.requestFullscreen().catch(() => { box.classList.add("is-full"); document.documentElement.classList.add("mindmap-open"); });
            } else { box.classList.add("is-full"); document.documentElement.classList.add("mindmap-open"); }
            setTimeout(sync, 60);
        }
        const sync = () => {
            const on = document.fullscreenElement === box || box.classList.contains("is-full");
            fullBtn.textContent = on ? "Exit full screen" : "Full screen";
            autoFit = true;
            resize();
        };
        document.addEventListener("fullscreenchange", sync);
        document.addEventListener("keydown", (e) => { if (box.isConnected && e.key === "Escape" && box.classList.contains("is-full")) toggleFull(); });

        // Theme switch: redraw with the new colours
        const mo = new MutationObserver(() => { if (!box.isConnected) return mo.disconnect(); draw(); });
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
        if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(stage);

        let ready = null;
        return {
            update(next) {
                list = next;
                paused = false;
                setStatus("");
                ready = ready || loadD3().then((lib) => { d3 = lib; wire(); resize(); }).catch(() => {
                    ready = null;
                    stage.querySelector(".lib-graph__hint").textContent = "The graph could not load. Check the connection and try again.";
                });
                ready.then(() => { if (!d3) return; autoFit = true; build(); resize(); });
            },
            pause() { paused = true; if (sim) sim.stop(); },
        };
    }

    window.__renderLibrary = function (out, json) {
        let data;
        try { data = JSON.parse(json); } catch (e) { data = null; }
        const all = (data && Array.isArray(data.notebooks) ? data.notebooks : []).filter((n) => n && okSlug(n.slug)).map((n) => ({
            slug: n.slug,
            title: String(n.title || n.slug),
            shelf: String(n.shelf || "Unsorted"),
            tags: Array.isArray(n.tags) ? n.tags.map(String) : [],
            status: STATUS[n.status] ? n.status : "in-progress",
            summary: String(n.summary || ""),
            source: okUrl(n.source) ? n.source : "",
            updated: Date.parse(n.updated) || 0,
            kind: n.kind === "book" ? "book" : "notebook",
            chapters: Array.isArray(n.chapters) ? n.chapters.filter((c) => c && okSlug(c.slug)).map((c) => ({ slug: c.slug, title: String(c.title || c.slug), minutes: +c.minutes || 1 })) : [],
            topics: Array.isArray(n.topics) ? n.topics.filter((t) => t && typeof t.id === "string").map((t) => ({ id: t.id, title: String(t.title || ""), text: String(t.text || ""), ch: okSlug(t.ch) ? t.ch : "" })) : [],
            questions: +n.questions || 0,
            tasks: { done: +(n.tasks && n.tasks.done) || 0, total: +(n.tasks && n.tasks.total) || 0 },
            minutes: +n.minutes || 1,
            links: Array.isArray(n.links) ? n.links.filter((l) => l && okSlug(l.to)).map((l) => ({ from: String(l.from || ""), to: l.to, ch: okSlug(l.ch) ? l.ch : "", id: String(l.id || "") })) : [],
        }));
        // A notebook, a book, a book chapter, or a section in either
        const href = (n, id, ch) => "/locked/" + n.slug + "/" + (ch ? ch + "/" : "") + (id ? "#" + encodeURIComponent(id) : "");
        const bookDone = (n) => n.kind === "book" && window.__bookProgress ? window.__bookProgress(n.slug, n.chapters) : null;
        const prefs0 = load("library-prefs", {});
        const shelves = [...new Set(all.map((n) => n.shelf))].sort((a, b) => a.localeCompare(b));
        save("library-hues", Object.fromEntries(shelves.map((s, i) => [s, PALETTE[i % PALETTE.length]])));
        const st = {
            shelf: shelves.includes(prefs0.shelf) ? prefs0.shelf : "",
            status: ["all", "active", "done", "due"].includes(prefs0.status) ? prefs0.status : "all",
            sort: ["updated", "opened", "title", "progress"].includes(prefs0.sort) ? prefs0.sort : "updated",
            view: ["list", "graph"].includes(prefs0.view) ? prefs0.view : "grid",
        };
        let graph = null;
        const savePrefs = () => save("library-prefs", st);

        const hour = new Date().getHours();
        const hello = hour < 5 ? "Working late" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
        const built = Date.parse(data && data.built) || 0;
        const sum = (f) => all.reduce((a, n) => a + f(n), 0);

        out.innerHTML = `<div class="lib">
<section class="lib-hero">
<p class="lib-hello">${hello}</p>
<p class="lib-sub">${all.length ? `${all.length} notebook${all.length === 1 ? "" : "s"} on ${shelves.length} shel${shelves.length === 1 ? "f" : "ves"}${built ? ". Updated " + esc(rel(built)) : ""}.` : "Your notebooks will appear here."}</p>
<div class="lib-stats">
<div class="lib-stat"><span class="lib-stat__n">${all.length}</span><span class="lib-stat__l">Notebooks</span></div>
<div class="lib-stat"><span class="lib-stat__n">${sum((n) => n.topics.length)}</span><span class="lib-stat__l">Topics</span></div>
<div class="lib-stat"><span class="lib-stat__n">${sum((n) => n.questions)}</span><span class="lib-stat__l">Revise questions</span></div>
<button type="button" class="lib-stat lib-stat--due" data-due-tile><span class="lib-stat__n" data-due-count>0</span><span class="lib-stat__l">Due for review</span></button>
</div>
</section>
<div class="lib-search" role="search">
${ICON.search}
<input type="search" placeholder="Search notebooks, topics, commands" aria-label="Search notebooks and topics" autocomplete="off" spellcheck="false" aria-controls="lib-results" aria-expanded="false" aria-autocomplete="list">
<kbd class="kbd-hint" aria-hidden="true">/</kbd>
<div class="lib-results" id="lib-results" role="listbox" aria-label="Search results" hidden></div>
</div>
<section class="lib-continue" data-continue hidden>
<h2 class="lib-h">Continue</h2>
<div class="lib-recent"></div>
</section>
<section class="lib-shelf">
<div class="lib-toolbar">
<div class="lib-chips" role="group" aria-label="Shelf"></div>
<div class="lib-controls">
<div class="lib-seg" role="group" aria-label="Status">
<button type="button" data-status="all">All</button><button type="button" data-status="active">Active</button><button type="button" data-status="done">Done</button><button type="button" data-status="due">Review due</button>
</div>
<label class="lib-sort"><span class="sr-only">Sort</span><select aria-label="Sort">
<option value="updated">Recently updated</option><option value="opened">Recently opened</option><option value="title">Title A to Z</option><option value="progress">Progress</option>
</select></label>
<div class="lib-view" role="group" aria-label="Layout">
<button type="button" data-view="grid" aria-label="Grid">${ICON.grid}</button><button type="button" data-view="list" aria-label="List">${ICON.list}</button><button type="button" data-view="graph" aria-label="Graph" title="Knowledge graph">${ICON.graph}</button>
</div>
</div>
</div>
<p class="lib-count" aria-live="polite"></p>
<div class="lib-grid"></div>
<div class="lib-graph" hidden></div>
<div class="lib-empty" hidden></div>
</section>
</div>`;

        const $ = (s) => out.querySelector(s);
        const grid = $(".lib-grid"), empty = $(".lib-empty"), count = $(".lib-count");
        const chips = $(".lib-chips"), sortSel = $(".lib-sort select");
        const q = $(".lib-search input"), results = $(".lib-results");

        function progress(n) {
            const b = bookDone(n);
            if (b && n.chapters.length) return b.done / n.chapters.length;
            return n.tasks.total ? n.tasks.done / n.tasks.total : (n.status === "done" ? 1 : 0);
        }
        function card(n, v, pins) {
            const pinned = pins.includes(n.slug);
            const due = isDue(n, v);
            const b = bookDone(n);
            const [pdone, ptotal, pword] = b ? [b.done, n.chapters.length, "chapters"] : [n.tasks.done, n.tasks.total, "to-dos"];
            const pct = ptotal ? Math.round(100 * pdone / ptotal) : null;
            return `<article class="lib-card" style="--hue:${hue(n.shelf)}">
<div class="lib-card__head"><span class="lib-mono" aria-hidden="true">${esc(initials(n.title))}</span>
<span class="lib-card__kicker"><span class="lib-card__shelf">${esc(n.shelf)}</span><span class="lib-status" data-status="${n.status}">${STATUS[n.status]}</span></span>
<button type="button" class="lib-pin" data-pin="${n.slug}" aria-pressed="${pinned}" aria-label="${pinned ? "Unpin" : "Pin"} ${esc(n.title)}" title="${pinned ? "Unpin" : "Pin to top"}">${ICON.pin}</button></div>
<h3 class="lib-card__title"><a href="${href(n)}">${esc(n.title)}</a></h3>
${n.summary ? `<p class="lib-card__sum">${esc(n.summary)}</p>` : ""}
${n.tags.length ? `<div class="lib-card__tags">${n.tags.slice(0, 5).map((t) => `<button type="button" class="lib-tag" data-tag="${esc(t)}">#${esc(t)}</button>`).join("")}</div>` : ""}
${pct !== null ? `<div class="lib-progress" title="${pdone} of ${ptotal} ${pword} done"><span class="lib-progress__bar"><span style="width:${pct}%"></span></span><span class="lib-progress__l">${pdone}/${ptotal}${b ? " ch" : ""}</span></div>` : ""}
<p class="lib-card__meta">${n.kind === "book" ? `<span class="lib-book">${n.chapters.length} chapter${n.chapters.length === 1 ? "" : "s"}</span>` : ""}<span>${n.topics.length} topic${n.topics.length === 1 ? "" : "s"}</span>${n.questions ? `<span>${n.questions} question${n.questions === 1 ? "" : "s"}</span>` : ""}<span>${n.minutes} min</span><span>${v[n.slug] ? "Opened " + esc(rel(v[n.slug])) : n.updated ? "Updated " + esc(rel(n.updated)) : ""}</span>${due ? '<span class="lib-due">Review due</span>' : ""}</p>
</article>`;
        }

        function draw() {
            const v = visits();
            const pins = (load("library-pins", { list: [] }).list || []).filter(okSlug);
            const dueN = all.filter((n) => isDue(n, v)).length;
            $("[data-due-count]").textContent = dueN;
            $("[data-due-tile]").classList.toggle("is-on", st.status === "due");

            // Shelf chips, with counts
            chips.innerHTML = [["", "All", all.length]].concat(shelves.map((s) => [s, s, all.filter((n) => n.shelf === s).length]))
                .map(([val, label, c]) => `<button type="button" class="lib-chip" data-shelf="${esc(val)}" aria-pressed="${st.shelf === val}"${val ? ` style="--hue:${hue(val)}"` : ""}>${esc(label)} <span class="chip__count">${c}</span></button>`).join("");
            out.querySelectorAll("[data-status]").forEach((b) => { if (b.tagName === "BUTTON") b.setAttribute("aria-pressed", String(b.dataset.status === st.status)); });
            out.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === st.view)));
            sortSel.value = st.sort;
            grid.dataset.view = st.view;

            let list = all.filter((n) => (!st.shelf || n.shelf === st.shelf) && (
                st.status === "all" || (st.status === "done" ? n.status === "done" : st.status === "due" ? isDue(n, v) : n.status !== "done")));
            const by = {
                updated: (a, b) => b.updated - a.updated,
                opened: (a, b) => (v[b.slug] || 0) - (v[a.slug] || 0) || b.updated - a.updated,
                title: (a, b) => a.title.localeCompare(b.title),
                progress: (a, b) => progress(b) - progress(a) || a.title.localeCompare(b.title),
            }[st.sort];
            list = list.sort((a, b) => (pins.includes(b.slug) - pins.includes(a.slug)) || by(a, b));
            grid.innerHTML = st.view === "graph" ? "" : list.map((n) => card(n, v, pins)).join("");
            grid.hidden = st.view === "graph";
            const gbox = $(".lib-graph");
            gbox.hidden = st.view !== "graph" || !list.length;
            if (st.view === "graph" && list.length) { graph = graph || makeGraph(gbox, href); graph.update(list); } else if (graph) graph.pause();
            count.textContent = all.length ? `${list.length} of ${all.length} notebook${all.length === 1 ? "" : "s"}` : "";
            if (!all.length) {
                empty.innerHTML = `<span class="lib-empty__icon">${ICON.book}</span><p><strong>No notebooks yet.</strong></p><p>Finish a course, send its Notion link, and it shows up here as a notebook with a mind map and revise questions.</p>`;
            } else if (!list.length) {
                empty.innerHTML = `<p><strong>Nothing matches these filters.</strong></p><p><button type="button" class="btn btn-ghost" data-reset>Show everything</button></p>`;
            }
            empty.hidden = !!list.length;
            count.hidden = !all.length;

            // Continue: the three most recently opened
            const recent = all.filter((n) => v[n.slug]).sort((a, b) => v[b.slug] - v[a.slug]).slice(0, 3);
            $("[data-continue]").hidden = !recent.length;
            $(".lib-recent").innerHTML = recent.map((n) => `<a class="lib-recent__item" href="${href(n)}" style="--hue:${hue(n.shelf)}"><span class="lib-mono" aria-hidden="true">${esc(initials(n.title))}</span><span class="lib-recent__text"><span class="lib-recent__title">${esc(n.title)}</span><span class="lib-recent__meta">Opened ${esc(rel(v[n.slug]))}</span></span></a>`).join("");
        }

        const wrap = $(".lib");
        wrap.addEventListener("click", (e) => {
            const t = e.target.closest("button");
            if (!t || !wrap.contains(t)) return;
            if (t.dataset.shelf !== undefined) st.shelf = st.shelf === t.dataset.shelf ? "" : t.dataset.shelf;
            else if (t.dataset.status && t.closest(".lib-seg")) st.status = t.dataset.status;
            else if (t.hasAttribute("data-due-tile")) st.status = st.status === "due" ? "all" : "due";
            else if (t.dataset.view) st.view = t.dataset.view;
            else if (t.hasAttribute("data-reset")) { st.shelf = ""; st.status = "all"; }
            else if (t.dataset.pin) {
                const pins = (load("library-pins", { list: [] }).list || []).filter(okSlug);
                const i = pins.indexOf(t.dataset.pin);
                if (i >= 0) pins.splice(i, 1); else pins.unshift(t.dataset.pin);
                save("library-pins", { list: pins.slice(0, 100) });
                draw();
                const again = out.querySelector(`[data-pin="${t.dataset.pin}"]`);
                if (again) again.focus();
                return;
            } else if (t.dataset.tag) { q.value = t.dataset.tag; search(); q.focus(); return; }
            else return;
            savePrefs();
            draw();
        });
        sortSel.addEventListener("change", () => { st.sort = sortSel.value; savePrefs(); draw(); });

        // Search across notebooks and their topics
        const docs = [];
        all.forEach((n) => {
            docs.push({ n, id: "", title: n.title, text: [n.summary, n.shelf, n.tags.join(" ")].join(" "), hay: [n.title, n.summary, n.shelf, n.tags.join(" ")].join(" ").toLowerCase() });
            const chTitle = (s) => (n.chapters.find((c) => c.slug === s) || {}).title || "";
            n.chapters.forEach((c, i) => docs.push({ n, id: "", ch: c.slug, title: c.title, where: n.title + " · Chapter " + (i + 1), text: n.topics.filter((t) => t.ch === c.slug).map((t) => t.title).join(", "), hay: [c.title, n.title].join(" ").toLowerCase() }));
            n.topics.forEach((t) => docs.push({ n, id: t.id, ch: t.ch, title: t.title, where: t.ch ? n.title + " › " + chTitle(t.ch) : n.title, text: t.text, hay: [t.title, t.text, n.title, t.ch ? chTitle(t.ch) : ""].join(" ").toLowerCase() }));
        });
        let active = -1;
        const hits = () => [...results.querySelectorAll(".lib-hit")];
        function setActive(i) {
            const hs = hits();
            active = hs.length ? (i + hs.length) % hs.length : -1;
            hs.forEach((h, k) => h.setAttribute("aria-selected", String(k === active)));
            if (active >= 0) { hs[active].scrollIntoView({ block: "nearest" }); q.setAttribute("aria-activedescendant", hs[active].id); }
            else q.removeAttribute("aria-activedescendant");
        }
        function search() {
            const terms = q.value.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
            if (!terms.length) { results.hidden = true; q.setAttribute("aria-expanded", "false"); active = -1; return; }
            const found = docs.filter((d) => terms.every((t) => d.hay.includes(t))).map((d) => {
                const tl = d.title.toLowerCase();
                return { d, score: terms.reduce((s, t) => s + (tl.includes(t) ? 3 : 0) + (d.n.title.toLowerCase().includes(t) ? 1 : 0), 0) + (d.id ? 0 : 0.5) };
            }).sort((a, b) => b.score - a.score).slice(0, 12);
            results.innerHTML = found.length ? found.map(({ d }, k) => `<a class="lib-hit" id="lib-hit-${k}" role="option" aria-selected="false" href="${href(d.n, d.id, d.ch)}" style="--hue:${hue(d.n.shelf)}">
<span class="lib-hit__title">${mark(d.title, terms)}</span>
<span class="lib-hit__where">${d.where ? esc(d.where) + " · " : d.n.kind === "book" ? "Book · " : "Notebook · "}${esc(d.n.shelf)}</span>
${d.text.trim() ? `<span class="lib-hit__snip">${mark(snippet(d.text.trim(), terms), terms)}</span>` : ""}</a>`).join("")
                : `<p class="lib-nohit">No matches for "${esc(q.value.trim())}".</p>`;
            results.hidden = false;
            q.setAttribute("aria-expanded", "true");
            setActive(found.length ? 0 : -1);
        }
        q.addEventListener("input", search);
        q.addEventListener("focus", () => { if (q.value.trim()) search(); });
        q.addEventListener("keydown", (e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive(active + 1); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active - 1); }
            else if (e.key === "Enter") { const h = hits()[active]; if (h) { e.preventDefault(); h.click(); } }
            else if (e.key === "Escape") { if (q.value) { q.value = ""; search(); } else q.blur(); }
        });
        wrap.addEventListener("focusout", () => setTimeout(() => { if (!out.querySelector(".lib-search").contains(document.activeElement)) { results.hidden = true; q.setAttribute("aria-expanded", "false"); } }, 120));
        // "/" or Ctrl+K jumps to search (not while typing somewhere else)
        const onKey = (e) => {
            if (!q.isConnected) return document.removeEventListener("keydown", onKey);
            const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName) || (document.activeElement && document.activeElement.isContentEditable);
            if ((e.key === "/" && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) { e.preventDefault(); q.focus(); q.select(); }
        };
        document.addEventListener("keydown", onKey);
        // Coming back to the tab: "Opened ..." times may have changed
        const onVis = () => { if (!grid.isConnected) return document.removeEventListener("visibilitychange", onVis); if (document.visibilityState === "visible") draw(); };
        document.addEventListener("visibilitychange", onVis);
        draw();
    };
})();

// Books (scripts/protect.cjs with a folder): a book home page and one page
// per chapter, all locked with the same key. Which chapters are done and the
// last one opened are kept in this browser (localStorage).
(function () {
    const safe = (fn) => { try { return fn(); } catch (e) { return null; } };
    const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const okSlug = (s) => typeof s === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
    const okUrl = (s) => typeof s === "string" && /^https:\/\/[^\s<>"]+$/.test(s);
    const pad = (n) => String(n).padStart(2, "0");
    const doneOf = (book) => new Set(((safe(() => JSON.parse(localStorage.getItem("book-done:" + book) || "null")) || {}).list || []).filter(okSlug));
    const saveDone = (book, set) => safe(() => localStorage.setItem("book-done:" + book, JSON.stringify({ list: [...set] })));
    const lastOf = (book) => { const v = safe(() => localStorage.getItem("book-last:" + book)); return okSlug(v) ? v : ""; };
    window.__bookProgress = (book, chapters) => { const d = doneOf(book); return { done: chapters.filter((c) => d.has(c.slug)).length, last: lastOf(book) }; };

    const chaptersOf = (list) => (Array.isArray(list) ? list : []).filter((c) => c && okSlug(c.slug)).map((c, i) => ({
        slug: c.slug, n: i + 1, title: String(c.title || c.slug), sub: String(c.sub || ""), minutes: +c.minutes || 1,
        sections: Array.isArray(c.sections) ? c.sections.filter((s) => s && typeof s.id === "string").map((s) => ({ id: s.id, title: String(s.title || "") })) : [],
    }));
    const STATUS = () => window.__libraryStatus || { planned: "Planned", "in-progress": "In progress", done: "Done", paused: "Paused" };
    function kicker(b) {
        const S = STATUS();
        const hue = window.__libraryHue ? window.__libraryHue(b.shelf) : 250;
        return `<span class="nb-bar__shelf" style="--hue:${hue}">${esc(b.shelf || "Unsorted")}</span>${S[b.status] ? `<span class="lib-status" data-status="${b.status}">${S[b.status]}</span>` : ""}${okUrl(b.source) ? `<a class="bk-src" href="${esc(b.source)}" target="_blank" rel="noopener noreferrer">${/^https:\/\/([a-z0-9-]+\.)*notion\.(so|site)\//i.test(b.source) ? "Open in Notion" : "Source"} ↗</a>` : ""}`;
    }
    const moveChildren = (from, to) => { while (from.firstChild) to.appendChild(from.firstChild); };
    const visit = (book) => { if (window.__libraryVisit) window.__libraryVisit(book); };

    // ── Book home ──
    function home(out, data, root) {
        const book = String(data.slug || "");
        if (!okSlug(book)) return null;
        const chs = chaptersOf(data.chapters);
        const done = doneOf(book), last = lastOf(book);
        const url = (c, id) => "/locked/" + book + "/" + c.slug + "/" + (id ? "#" + encodeURIComponent(id) : "");
        const nDone = chs.filter((c) => done.has(c.slug)).length;
        const pct = chs.length ? Math.round(100 * nDone / chs.length) : 0;
        const next = chs.find((c) => c.slug === last && !done.has(c.slug)) || chs.find((c) => !done.has(c.slug)) || chs[0];
        const mins = chs.reduce((a, c) => a + c.minutes, 0);
        const title = String(data.title || book);
        // The visible title becomes the book's; Lock puts the public one back
        const pt = root.querySelector(".page-title");
        if (pt) { if (pt.dataset.publicTitle === undefined) pt.dataset.publicTitle = pt.textContent; pt.textContent = title; }
        const overview = document.createElement("div");
        overview.className = "prose bk-overview";
        moveChildren(out, overview);
        overview.querySelector("h1") && overview.querySelector("h1").remove(); // the page title already says it
        // Book map: one branch per chapter, its sections under it
        const total = chs.reduce((a, c) => a + 1 + c.sections.length, 1);
        const clean = (s) => s.replace(/[[\]]/g, (m) => (m === "[" ? "(" : ")"));
        const mapText = "# " + clean(title) + "\n" + chs.map((c) => `## [${pad(c.n)} · ${clean(c.title)}](${url(c)})${done.has(c.slug) ? " ✓" : ""}${total > 36 ? " <!-- fold -->" : ""}\n` + c.sections.map((s) => `- [${clean(s.title)}](${url(c, s.id)})`).join("\n")).join("\n");
        const circ = 2 * Math.PI * 44;
        const state = (c) => done.has(c.slug) ? ["done", "✓ Done"] : c.slug === last ? ["reading", "● Reading"] : ["", "Not started"];
        const wrap = document.createElement("div");
        wrap.className = "bk-home";
        wrap.innerHTML = `<nav class="bk-crumbs" aria-label="Breadcrumb"><a href="/locked/">Library</a><span aria-hidden="true">/</span><span>${esc(title)}</span></nav>
<section class="bk-hero"><div><p class="bk-kicker">${kicker(data)}</p>${data.summary ? `<p class="bk-lede">${esc(data.summary)}</p>` : ""}</div>
<div class="bk-ring" title="${nDone} of ${chs.length} chapters done"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="bk-ring__bg" cx="50" cy="50" r="44"/><circle class="bk-ring__fg" cx="50" cy="50" r="44" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - pct / 100)}"/></svg><span><strong>${pct}%</strong><small>${nDone} of ${chs.length}</small></span></div></section>
${next ? `<a class="bk-continue" href="${url(next)}"><span class="bk-num">${next.n}</span><span><small>${nDone === chs.length ? "Read again" : nDone || last ? "Continue reading" : "Start reading"}</small><b>${esc(next.title)}</b></span><span class="bk-go">${next.minutes} min →</span></a>` : ""}
<div class="bk-stats"><div><b>${chs.length}</b><span>Chapters</span></div><div><b>${chs.reduce((a, c) => a + c.sections.length, 0)}</b><span>Topics</span></div><div><b>${mins >= 60 ? Math.round(mins / 6) / 10 + " h" : mins + " min"}</b><span>Reading time</span></div><div><b>${nDone}</b><span>Done</span></div></div>
<div class="bk-slot"></div>
<p class="bk-h">Book map</p><div class="prose bk-map"><pre><code class="language-markmap"></code></pre></div>
<p class="bk-h">Chapters</p>
<ol class="bk-toc">${chs.map((c) => { const [s, l] = state(c); return `<li${c.slug === last ? " data-current" : ""}><a href="${url(c)}"><span class="bk-toc__n">${pad(c.n)}</span><span class="bk-toc__t"><b>${esc(c.title)}</b>${c.sub ? `<small>${esc(c.sub)}</small>` : ""}</span><span class="bk-toc__m">${c.minutes} min</span><span class="bk-pill" data-s="${s}">${l}</span></a></li>`; }).join("")}</ol>`;
        wrap.querySelector("code.language-markmap").textContent = mapText;
        if (overview.textContent.trim() || overview.querySelector("img, pre, table")) wrap.querySelector(".bk-slot").replaceWith(overview);
        else wrap.querySelector(".bk-slot").remove();
        out.classList.remove("prose");
        out.appendChild(wrap);
        root.classList.add("is-book");
        visit(book);
        return null;
    }

    // ── Chapter page ──
    function chapter(out, data, root) {
        const b = data.book || {};
        const book = String(b.slug || "");
        const chs = chaptersOf(data.chapters);
        const i = chs.findIndex((c) => c.slug === data.current);
        if (!okSlug(book) || i < 0) return null;
        const c = chs[i], prev = chs[i - 1], next = chs[i + 1];
        const url = (x) => "/locked/" + book + "/" + x.slug + "/";
        const done = doneOf(book);
        safe(() => localStorage.setItem("book-last:" + book, c.slug));
        visit(book);
        const title = String(b.title || book);
        const initials = (String(title).match(/[A-Za-z0-9]+/g) || ["?"]).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
        const hue = window.__libraryHue ? window.__libraryHue(b.shelf) : 250;

        const main = document.createElement("div");
        main.className = "prose bk-main";
        moveChildren(out, main);
        let h1 = main.querySelector("h1");
        if (!h1) { h1 = document.createElement("h1"); h1.textContent = c.title; main.prepend(h1); }
        const kick = document.createElement("p");
        kick.className = "bk-ckicker";
        kick.innerHTML = `<span class="nb-bar__shelf" style="--hue:${hue}">Chapter ${c.n} of ${chs.length}</span><span>${c.minutes} min read</span>`;
        h1.before(kick);
        const foot = document.createElement("div");
        foot.className = "bk-foot";
        foot.innerHTML = `<label class="bk-done"><input type="checkbox"${done.has(c.slug) ? " checked" : ""}><span><b>Mark chapter done</b><small>Counts towards the book's progress and its library card.</small></span></label>
<nav class="bk-pager" aria-label="Chapters">${prev ? `<a class="bk-prev" href="${url(prev)}" rel="prev"><small>← Previous <kbd>[</kbd></small><b>${prev.n}. ${esc(prev.title)}</b></a>` : "<span></span>"}${next ? `<a class="bk-next" href="${url(next)}" rel="next"><small>Next <kbd>]</kbd> →</small><b>${next.n}. ${esc(next.title)}</b></a>` : `<a class="bk-next" href="/locked/${book}/"><small>Last chapter</small><b>Back to the book</b></a>`}</nav>`;
        main.appendChild(foot);

        const list = () => { const d = doneOf(book); return `<ul class="bk-chlist">${chs.map((x) => `<li><a href="${url(x)}"${x.slug === c.slug ? ' aria-current="page"' : ""}><span class="bk-chlist__n">${pad(x.n)}</span><span>${esc(x.title)}</span><span class="bk-chlist__tick" aria-label="${d.has(x.slug) ? "done" : ""}">${d.has(x.slug) ? "✓" : ""}</span></a></li>`).join("")}</ul>`; };
        const head = () => { const n = chs.filter((x) => doneOf(book).has(x.slug)).length; return `<a class="bk-book" href="/locked/${book}/"><span class="lib-mono" style="--hue:${hue}">${esc(initials)}</span><span class="bk-book__t"><b>${esc(title)}</b><small>${n} of ${chs.length} chapters done</small><span class="bk-mini"><span style="width:${chs.length ? Math.round(100 * n / chs.length) : 0}%"></span></span></span></a>`; };

        out.classList.remove("prose");
        root.classList.add("is-chapter");
        out.innerHTML = `<div class="bk-progress" aria-hidden="true"><span></span></div>
<nav class="bk-crumbs" aria-label="Breadcrumb"><a href="/locked/">Library</a><span aria-hidden="true">/</span><a href="/locked/${book}/">${esc(title)}</a><span aria-hidden="true">/</span><span>Chapter ${c.n}</span></nav>
<div class="bk-mbar"><button type="button" class="bk-mbar__btn" aria-haspopup="dialog" aria-expanded="false"><b>${esc(title)}</b><span>› ${c.n}. ${esc(c.title)}</span><span aria-hidden="true">▾</span></button><span class="bk-mbar__n">${c.n}/${chs.length}</span></div>
<div class="bk-layout">
<aside class="bk-side" aria-label="Chapters"><div class="bk-side__head">${head()}</div><p class="bk-h">Chapters</p><div class="bk-side__list">${list()}</div></aside>
<div class="bk-slot"></div>
<aside class="bk-otp" aria-label="On this page"><p class="bk-h">On this page</p><div class="bk-otp__list"></div></aside>
</div>
<nav class="bk-mpager" aria-label="Chapters">${prev ? `<a href="${url(prev)}">← Prev</a>` : '<span class="is-off">← Prev</span>'}<span>${c.n} of ${chs.length}</span>${next ? `<a href="${url(next)}">Next →</a>` : `<a href="/locked/${book}/">Book</a>`}</nav>
<div class="bk-scrim" hidden></div>
<div class="bk-sheet" role="dialog" aria-label="Chapters" hidden><div class="bk-sheet__grab"></div><div class="bk-side__head">${head()}</div><div class="bk-side__list">${list()}</div></div>`;
        out.querySelector(".bk-slot").replaceWith(main);

        const sheet = out.querySelector(".bk-sheet"), scrim = out.querySelector(".bk-scrim"), mbtn = out.querySelector(".bk-mbar__btn");
        const openSheet = (on) => {
            sheet.hidden = !on; scrim.hidden = !on;
            mbtn.setAttribute("aria-expanded", String(on));
            document.documentElement.classList.toggle("mindmap-open", on);
            if (on) { const cur = sheet.querySelector('[aria-current="page"]'); if (cur) cur.focus(); } else mbtn.focus({ preventScroll: true });
        };
        mbtn.addEventListener("click", () => openSheet(true));
        scrim.addEventListener("click", () => openSheet(false));
        foot.querySelector("input").addEventListener("change", (e) => {
            const d = doneOf(book);
            if (e.target.checked) d.add(c.slug); else d.delete(c.slug);
            saveDone(book, d);
            out.querySelectorAll(".bk-side__head").forEach((x) => { x.innerHTML = head(); });
            out.querySelectorAll(".bk-side__list").forEach((x) => { x.innerHTML = list(); });
        });

        // Reading progress, "On this page" following along, [ and ] for chapters
        const bar = out.querySelector(".bk-progress span");
        const otp = out.querySelector(".bk-otp__list");
        let heads = [];
        const spy = () => {
            if (!main.isConnected) { window.removeEventListener("scroll", spy); document.removeEventListener("keydown", onKey); return; }
            const r = main.getBoundingClientRect();
            const p = Math.max(0, Math.min(1, (window.innerHeight * 0.35 - r.top) / Math.max(1, r.height - window.innerHeight * 0.5)));
            bar.style.width = Math.round(p * 100) + "%";
            let cur = heads[0];
            heads.forEach((h) => { if (h.getBoundingClientRect().top < 140) cur = h; });
            otp.querySelectorAll("a").forEach((a) => a.classList.toggle("is-on", !!cur && a.dataset.to === cur.id));
        };
        const onKey = (e) => {
            if (!main.isConnected) return document.removeEventListener("keydown", onKey);
            const t = document.activeElement;
            if (e.ctrlKey || e.metaKey || e.altKey || (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable))) return;
            if (e.key === "]" && next) location.href = url(next);
            else if (e.key === "[" && prev) location.href = url(prev);
            else if (e.key === "Escape" && !sheet.hidden) openSheet(false);
        };
        window.addEventListener("scroll", spy, { passive: true });
        document.addEventListener("keydown", onKey);
        return {
            // After headings have their ids
            after() {
                heads = [...main.querySelectorAll("h2[id]")];
                const text = (h) => [...h.childNodes].filter((n) => !(n.classList && n.classList.contains("heading-anchor"))).map((n) => n.textContent).join("").trim();
                otp.innerHTML = heads.map((h) => `<a href="#${encodeURIComponent(h.id)}" data-to="${esc(h.id)}">${esc(text(h))}</a>`).join("");
                out.querySelector(".bk-otp").hidden = heads.length < 2;
                spy();
            },
        };
    }

    // Called by the locked-page code right after decrypting, before headings get ids
    window.__bookSetup = function (out, root) {
        const read = (sel) => { const s = out.querySelector(sel); if (!s) return null; let d = null; try { d = JSON.parse(s.textContent); } catch (e) { d = null; } s.remove(); return d && typeof d === "object" ? d : null; };
        const h = read("script[data-book]");
        if (h) return home(out, h, root);
        const c = read("script[data-chapter]");
        if (c) return chapter(out, c, root);
        return null;
    };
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
        // The library dashboard: drawn from its JSON, not prose
        const libJson = out.querySelector("script[data-library]");
        if (libJson && window.__renderLibrary) {
            out.classList.remove("prose");
            root.classList.add("is-library");
            window.__renderLibrary(out, libJson.textContent);
            return;
        }
        // A book home or chapter: its own layout around the content
        const bookCtl = window.__bookSetup ? window.__bookSetup(out, root) : null;
        // A notebook: a bar back to the library, its shelf, status and source
        const nbJson = out.querySelector("script[data-notebook]");
        let nb = null;
        if (nbJson) { try { nb = JSON.parse(nbJson.textContent); } catch (e) { nb = null; } nbJson.remove(); }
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
        if (nb && typeof nb === "object") {
            const bar = document.createElement("nav");
            bar.className = "nb-bar";
            bar.setAttribute("aria-label", "Notebook");
            const S = window.__libraryStatus || {};
            const shelf = String(nb.shelf || "");
            const src = typeof nb.source === "string" && /^https:\/\/[^\s<>"]+$/.test(nb.source) ? nb.source : "";
            const back = document.createElement("a");
            back.className = "nb-bar__back";
            back.href = "/locked/";
            back.textContent = "← Library";
            bar.append(back);
            if (shelf) {
                const s = document.createElement("span");
                s.className = "nb-bar__shelf";
                if (window.__libraryHue) s.style.setProperty("--hue", window.__libraryHue(shelf));
                s.textContent = shelf;
                bar.append(s);
            }
            if (S[nb.status]) {
                const s = document.createElement("span");
                s.className = "lib-status";
                s.dataset.status = nb.status;
                s.textContent = S[nb.status];
                bar.append(s);
            }
            if (src) {
                const a = document.createElement("a");
                a.className = "nb-bar__src";
                a.href = src;
                a.target = "_blank";
                a.rel = "noopener noreferrer";
                a.textContent = (/^https:\/\/([a-z0-9-]+\.)*notion\.(so|site)\//i.test(src) ? "Open in Notion" : "Source") + " ↗";
                bar.append(a);
            }
            out.prepend(bar);
            const m = location.pathname.match(/\/locked\/([a-z0-9-]+)\/?$/);
            if (m && window.__libraryVisit) window.__libraryVisit(m[1]);
        }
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
        if (bookCtl && bookCtl.after) bookCtl.after();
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
        out.classList.add("prose");
        root.classList.remove("is-library", "is-book", "is-chapter");
        const pt = root.querySelector(".page-title");
        if (pt && pt.dataset.publicTitle !== undefined) { pt.textContent = pt.dataset.publicTitle; delete pt.dataset.publicTitle; }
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
