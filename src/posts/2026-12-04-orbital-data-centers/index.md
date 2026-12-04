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
<%= render("../../_partials/post-header.html", { title, image: typeof image !== "undefined" ? image : null, url, description, caption: typeof caption !== "undefined" ? caption : "", date, tags, reading_time }) %>

On November 25, 2026 the FCC approved SpaceX's plan for up to one million "Starmind" satellites that run AI workloads in orbit, according to [CNBC](https://www.cnbc.com/2026/11/25/spacex-fcc-satellite-approval.html). The headline number is hard to picture, so I turned it into questions with answers: how many satellites equal one ground data center, how big is that next to all the data centers on Earth, and is there room for them?

I checked the figures against several reports. Where sources disagree, I say so, and the charts that use my own arithmetic say so too.

## What one satellite can do

SpaceX describes its first design, AI1, as averaging about 120 kW of AI compute with a 150 kW peak, according to [Notebookcheck](https://www.notebookcheck.net/SpaceX-lists-AI1-satellite-cooling-specs-for-Starmind-data-center-in-space.1340218.0.html). A later report cites an average near 175 kW and up to 250 kW with batteries, but [notes](https://www.nextbigfuture.com/2026/07/spacex-ai-satellites-will-have-250-kilowatts-of-power.html) that AI1 may not be the design used at scale.

That matters, because many summaries mix the average and the peak. I use the 120 kW average as the main case and 175 kW as the optimistic one.

<div style="margin:2rem 0 0.4rem;padding:1.25rem;border:1px solid var(--border);border-radius:var(--radius);background:var(--bg-elev);overflow-x:auto;">
<svg viewBox="0 0 640 330" role="img" aria-label="Diagram of one orbital compute satellite. Sunlight hits a solar array, which powers AI chips. Almost all the power turns into heat, which only radiators can shed into space. The chips talk to other satellites over laser links, which reach the ground through the Starlink mesh and a ground station." style="width:100%;min-width:560px;height:auto;display:block;font-family:var(--font-sans);">
<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--fg-subtle)"></path></marker></defs>
<text x="0" y="16" font-size="13.5" font-weight="700" fill="var(--fg)">One compute satellite: power in, heat out, data over lasers</text>
<rect x="10" y="50" width="120" height="60" rx="8" fill="var(--bg)" stroke="var(--diff-medium)" stroke-width="1.6"></rect>
<text x="70" y="74" font-size="13" font-weight="700" text-anchor="middle" fill="var(--fg)">Sun</text>
<text x="70" y="94" font-size="11.5" text-anchor="middle" fill="var(--fg-muted)">1,361 W per m²</text>
<rect x="190" y="50" width="150" height="60" rx="8" fill="var(--bg)" stroke="var(--accent)" stroke-width="1.6"></rect>
<text x="265" y="74" font-size="13" font-weight="700" text-anchor="middle" fill="var(--fg)">Solar array</text>
<text x="265" y="94" font-size="11.5" text-anchor="middle" fill="var(--fg-muted)">~290 m² for 120 kW</text>
<rect x="410" y="50" width="140" height="60" rx="8" fill="var(--bg)" stroke="var(--accent)" stroke-width="1.6"></rect>
<text x="480" y="74" font-size="13" font-weight="700" text-anchor="middle" fill="var(--fg)">AI chips</text>
<text x="480" y="94" font-size="11.5" text-anchor="middle" fill="var(--fg-muted)">~120 kW average</text>
<line x1="130" y1="80" x2="188" y2="80" stroke="var(--fg-subtle)" stroke-width="1.6" marker-end="url(#ah)"></line>
<line x1="340" y1="80" x2="408" y2="80" stroke="var(--fg-subtle)" stroke-width="1.6" marker-end="url(#ah)"></line>
<text x="374" y="72" font-size="11" text-anchor="middle" fill="var(--fg-subtle)">power</text>
<rect x="410" y="170" width="140" height="60" rx="8" fill="var(--bg)" stroke="var(--diff-hard)" stroke-width="1.6"></rect>
<text x="480" y="194" font-size="13" font-weight="700" text-anchor="middle" fill="var(--fg)">Radiators</text>
<text x="480" y="214" font-size="11.5" text-anchor="middle" fill="var(--fg-muted)">130 m² or more</text>
<line x1="480" y1="110" x2="480" y2="168" stroke="var(--fg-subtle)" stroke-width="1.6" marker-end="url(#ah)"></line>
<text x="492" y="136" font-size="11" fill="var(--fg-subtle)">almost all of it</text>
<text x="492" y="150" font-size="11" fill="var(--fg-subtle)">becomes heat</text>
<text x="560" y="196" font-size="11" fill="var(--fg-subtle)">heat leaves</text>
<text x="560" y="210" font-size="11" fill="var(--fg-subtle)">only by glow</text>
<rect x="190" y="170" width="150" height="60" rx="8" fill="var(--bg)" stroke="var(--accent)" stroke-width="1.6"></rect>
<text x="265" y="194" font-size="13" font-weight="700" text-anchor="middle" fill="var(--fg)">Laser links</text>
<text x="265" y="214" font-size="11.5" text-anchor="middle" fill="var(--fg-muted)">to neighbour satellites</text>
<line x1="410" y1="200" x2="342" y2="200" stroke="var(--fg-subtle)" stroke-width="1.6" marker-end="url(#ah)"></line>
<text x="376" y="192" font-size="11" text-anchor="middle" fill="var(--fg-subtle)">data</text>
<rect x="190" y="265" width="150" height="52" rx="8" fill="var(--bg)" stroke="var(--fg-subtle)" stroke-width="1.6"></rect>
<text x="265" y="289" font-size="13" font-weight="700" text-anchor="middle" fill="var(--fg)">Starlink mesh</text>
<text x="265" y="309" font-size="11.5" text-anchor="middle" fill="var(--fg-muted)">relays to the ground</text>
<line x1="265" y1="232" x2="265" y2="263" stroke="var(--fg-subtle)" stroke-width="1.6" marker-end="url(#ah)"></line>
<rect x="410" y="265" width="140" height="52" rx="8" fill="var(--bg)" stroke="var(--fg-subtle)" stroke-width="1.6"></rect>
<text x="480" y="289" font-size="13" font-weight="700" text-anchor="middle" fill="var(--fg)">Ground station</text>
<text x="480" y="309" font-size="11.5" text-anchor="middle" fill="var(--fg-muted)">your request</text>
<line x1="342" y1="291" x2="408" y2="291" stroke="var(--fg-subtle)" stroke-width="1.6" marker-end="url(#ah)"></line>
</svg>
</div>

The diagram shows why size is limited. Everything a chip uses turns into heat, and in space heat can only leave by radiating. My rough numbers: sunlight gives about 1,361 W per square metre, so a 30% efficient array needs about 290 m² for 120 kW. A radiator at 300 K sheds at most about 460 W per square metre per face, so two faces need at least 130 m². Real radiators are bigger. A single satellite is already a large sheet of metal.

## How many satellites equal one data center?

Divide the data center's power by the power of one satellite:

<div style="margin:2rem 0 0.4rem;padding:1.25rem 1.25rem 0.9rem;border:1px solid var(--border);border-radius:var(--radius);background:var(--bg-elev);overflow-x:auto;">
<svg viewBox="0 0 640 196" role="img" aria-label="Bar chart of satellites needed to match a ground data center at 120 kilowatts per satellite: 9 for 1 megawatt, 167 for 20 megawatts, 834 for 100 megawatts and 8,334 for 1 gigawatt." style="width:100%;min-width:520px;height:auto;display:block;font-family:var(--font-sans);">
<text x="0" y="16" font-size="13.5" font-weight="700" fill="var(--fg)">Satellites needed to match one ground data center</text>
<text x="0" y="33" font-size="11.5" fill="var(--fg-subtle)">At SpaceX's stated 120 kW average per AI1 satellite (rounded up)</text>
<text x="0" y="63" font-size="13" fill="var(--fg)">1 MW edge site</text>
<rect x="190" y="48" width="3.0" height="20" rx="3" fill="var(--accent)"></rect>
<text x="201.0" y="63" font-size="12.5" font-weight="600" fill="var(--fg-muted)">9</text>
<text x="0" y="101" font-size="13" fill="var(--fg)">20 MW enterprise site</text>
<rect x="190" y="86" width="6.0" height="20" rx="3" fill="var(--accent)"></rect>
<text x="204.0" y="101" font-size="12.5" font-weight="600" fill="var(--fg-muted)">167</text>
<text x="0" y="139" font-size="13" fill="var(--fg)">100 MW regional site</text>
<rect x="190" y="124" width="30.0" height="20" rx="3" fill="var(--accent)"></rect>
<text x="228.0" y="139" font-size="12.5" font-weight="600" fill="var(--fg-muted)">834</text>
<text x="0" y="177" font-size="13" fill="var(--fg)">1 GW AI campus</text>
<rect x="190" y="162" width="300.0" height="20" rx="3" fill="var(--diff-medium)"></rect>
<text x="498.0" y="177" font-size="12.5" font-weight="600" fill="var(--fg-muted)">8,334</text>
</svg>
</div>

| Ground facility | Power | At 120 kW each | At 175 kW each |
|---|---|---|---|
| Edge site | 1 MW | 9 | 6 |
| Enterprise site | 20 MW | 167 | 115 |
| Regional site | 100 MW | 834 | 572 |
| Hyperscale AI campus | 1 GW | 8,334 | 5,715 |

One gigawatt-class campus therefore needs thousands of satellites, which matches the idea of a swarm. Google's [Project Suncatcher](https://research.google/blog/exploring-a-space-based-scalable-ai-infrastructure-system-design/) sketches the same idea at small scale: 81 satellites flying within a 1 km radius at 650 km altitude. It is a design study, and analysts flag formation flying and maintenance as open problems.

## How big is a million satellites?

A million satellites at 120 kW is 120 GW. At 175 kW it is 175 GW. Compare that with what exists today:

<div style="margin:2rem 0 0.4rem;padding:1.25rem 1.25rem 0.9rem;border:1px solid var(--border);border-radius:var(--radius);background:var(--bg-elev);overflow-x:auto;">
<svg viewBox="0 0 640 272" role="img" aria-label="Bar chart of power capacity. China 34 gigawatts and the United States 62 gigawatts installed in March 2026. World data center capacity 123 gigawatts in 2025 and an estimated 161 in 2026. A full Starmind constellation would be 120 gigawatts at 120 kilowatts per satellite, or 175 gigawatts at 175 kilowatts." style="width:100%;min-width:520px;height:auto;display:block;font-family:var(--font-sans);">
<text x="0" y="16" font-size="13.5" font-weight="700" fill="var(--fg)">A full Starmind constellation vs. all data centers on Earth</text>
<text x="0" y="33" font-size="11.5" fill="var(--fg-subtle)">Gigawatts. Starmind bars are my arithmetic: 1,000,000 satellites x average power</text>
<text x="0" y="63" font-size="13" fill="var(--fg)">China, installed (Mar 2026)</text>
<rect x="215" y="48" width="56.3" height="20" rx="3" fill="var(--fg-subtle)"></rect>
<text x="279.3" y="63" font-size="12.5" font-weight="600" fill="var(--fg-muted)">34 GW</text>
<text x="0" y="101" font-size="13" fill="var(--fg)">US, installed (Mar 2026)</text>
<rect x="215" y="86" width="103.1" height="20" rx="3" fill="var(--fg-subtle)"></rect>
<text x="326.1" y="101" font-size="12.5" font-weight="600" fill="var(--fg-muted)">62 GW</text>
<text x="0" y="139" font-size="13" fill="var(--fg)">World, 2025 estimate</text>
<rect x="215" y="124" width="203.7" height="20" rx="3" fill="var(--accent)"></rect>
<text x="426.7" y="139" font-size="12.5" font-weight="600" fill="var(--fg-muted)">123 GW</text>
<text x="0" y="177" font-size="13" fill="var(--fg)">World, 2026 estimate</text>
<rect x="215" y="162" width="266.8" height="20" rx="3" fill="var(--accent)"></rect>
<text x="489.8" y="177" font-size="12.5" font-weight="600" fill="var(--fg-muted)">161 GW</text>
<text x="0" y="215" font-size="13" fill="var(--fg)">Starmind at 120 kW each</text>
<rect x="215" y="200" width="198.9" height="20" rx="3" fill="var(--diff-medium)"></rect>
<text x="421.9" y="215" font-size="12.5" font-weight="600" fill="var(--fg-muted)">120 GW</text>
<text x="0" y="253" font-size="13" fill="var(--fg)">Starmind at 175 kW each</text>
<rect x="215" y="238" width="290.0" height="20" rx="3" fill="var(--diff-medium)"></rect>
<text x="513.0" y="253" font-size="12.5" font-weight="600" fill="var(--fg-muted)">175 GW</text>
</svg>
</div>

TrendForce puts global data center power capacity at about 123 GW in 2025 and 161 GW in 2026 (a [TrendForce estimate](https://www.trendforce.com/insights/data-center-tracker-001)). S&P Global counts about 62 GW installed in the United States and 34 GW in China as of March 2026 ([S&P Global](https://www.spglobal.com/market-intelligence/en/news-insights/articles/2026/6/data-center-power-demand-to-more-than-double-by-2030-s-p-webinar-102727689)). Those sources measure capacity in slightly different ways, so treat the comparison as order of magnitude.

For one company's scale: [AWS](https://www.datacenterdynamics.com/en/news/aws-says-it-added-more-data-center-capacity-than-any-other-company-in-2025-including-12gw-in-q4/) said it added about 3.8 GW in the year to October 2025, which is roughly 32,000 Starmind satellites' worth of power at 120 kW each. I could not confirm total capacity per cloud provider from a primary source, so I left those figures out.

## Is there room around Earth?

Counting satellites rather than watts:

<div style="margin:2rem 0 0.4rem;padding:1.25rem 1.25rem 0.9rem;border:1px solid var(--border);border-radius:var(--radius);background:var(--bg-elev);overflow-x:auto;">
<svg viewBox="0 0 640 196" role="img" aria-label="Bar chart of satellite counts. 17,099 active satellites today, of which 11,148 are Starlink. The FCC milestone for November 2035 is 100,000 Starmind satellites, and the full approval is 1,000,000." style="width:100%;min-width:520px;height:auto;display:block;font-family:var(--font-sans);">
<text x="0" y="16" font-size="13.5" font-weight="700" fill="var(--fg)">Satellites in orbit today vs. what Starmind is approved for</text>
<text x="0" y="33" font-size="11.5" fill="var(--fg-subtle)">Active counts as of October 26, 2026 (Jonathan McDowell's catalog)</text>
<text x="0" y="63" font-size="13" fill="var(--fg)">Active satellites today</text>
<rect x="190" y="48" width="5.5" height="20" rx="3" fill="var(--fg-subtle)"></rect>
<text x="203.5" y="63" font-size="12.5" font-weight="600" fill="var(--fg-muted)">17,099</text>
<text x="0" y="101" font-size="13" fill="var(--fg)">Starlink (part of that)</text>
<rect x="190" y="86" width="3.6" height="20" rx="3" fill="var(--fg-subtle)"></rect>
<text x="201.6" y="101" font-size="12.5" font-weight="600" fill="var(--fg-muted)">11,148</text>
<text x="0" y="139" font-size="13" fill="var(--fg)">FCC gate, Nov 2035</text>
<rect x="190" y="124" width="32.0" height="20" rx="3" fill="var(--accent)"></rect>
<text x="230.0" y="139" font-size="12.5" font-weight="600" fill="var(--fg-muted)">100,000</text>
<text x="0" y="177" font-size="13" fill="var(--fg)">Starmind, full approval</text>
<rect x="190" y="162" width="320.0" height="20" rx="3" fill="var(--diff-medium)"></rect>
<text x="518.0" y="177" font-size="12.5" font-weight="600" fill="var(--fg-muted)">1,000,000</text>
</svg>
</div>

About 17,100 satellites are active today, and about two thirds are Starlink. A million is roughly 58 times that. The approved orbits sit between about 500 and 1,002 km ([CNBC](https://www.cnbc.com/2026/11/25/spacex-fcc-satellite-approval.html)).

Space itself is huge. The limit is traffic and debris. SpaceX reported roughly 300,000 collision-avoidance manoeuvres in 2025, nearly 40 per Starlink satellite, according to [Space.com](https://www.space.com/space-exploration/satellites/every-spacex-starlink-satellite-has-to-dodge-a-collision-almost-weekly-and-experts-fear-the-worst). The FCC order only partly approved the application. It deferred the debris plan for satellites above about 370 miles, and SpaceX asked for a waiver of the five-year reentry rule. Amazon's Kuiper unit, Viasat and the American Astronomical Society opposed the plan, and the FCC denied their petitions ([PPC Land](https://ppc.land/spacex-wins-fcc-approval-for-up-to-1-million-data-centers-in-orbit/)). Scientists are [skeptical](https://www.npr.org/2026/11/26/g-s1-155940/fcc-spacex-satellites-data-centers-in-space).

## What the deadlines say

SpaceX must put at least one satellite in its assigned orbit by November 25, 2033, and all one million by November 25, 2040 ([Engadget](https://www.engadget.com/2329071/spacex-gets-fcc-approval-to-deploy-1-million-satellites-for-its-ai-orbital-data-center/)). One report adds a 100,000 satellite gate for November 2035 ([Baxtel](https://baxtel.com/news/fcc-approves-spacex-starmind-plan-for-one-million-orbital-data-centers)). A first prototype launch is targeted for late 2027.

So the approval is a ceiling with a long runway, not a launch schedule. The launch rate it would imply:

<div style="margin:2rem 0 0.4rem;padding:1.25rem 1.25rem 0.9rem;border:1px solid var(--border);border-radius:var(--radius);background:var(--bg-elev);overflow-x:auto;">
<svg viewBox="0 0 640 120" role="img" aria-label="Bar chart of satellites per day. Building the full constellation between late 2027 and 2040 takes about 211 launches of satellites per day. Replacing a 1,000,000-satellite fleet with a 5-year life takes about 548 per day." style="width:100%;min-width:520px;height:auto;display:block;font-family:var(--font-sans);">
<text x="0" y="16" font-size="13.5" font-weight="700" fill="var(--fg)">Satellites to launch every day</text>
<text x="0" y="33" font-size="11.5" fill="var(--fg-subtle)">My arithmetic. The 5-year life is an assumption, not a SpaceX figure</text>
<text x="0" y="63" font-size="13" fill="var(--fg)">Build-out, late 2027 to 2040</text>
<rect x="215" y="48" width="111.7" height="20" rx="3" fill="var(--accent)"></rect>
<text x="334.7" y="63" font-size="12.5" font-weight="600" fill="var(--fg-muted)">211 / day</text>
<text x="0" y="101" font-size="13" fill="var(--fg)">Steady state, 5-year life</text>
<rect x="215" y="86" width="290.0" height="20" rx="3" fill="var(--diff-medium)"></rect>
<text x="513.0" y="101" font-size="12.5" font-weight="600" fill="var(--fg-muted)">548 / day</text>
</svg>
</div>

If building starts in late 2027 and ends in 2040, that is about 211 satellites per day for 13 years. Once the fleet exists, a 5-year life means replacing 200,000 a year, about 548 per day. SpaceX has not published a design life, so the second bar is an assumption. It does show the real cost of the idea: orbit is not a building you build once.

## Takeaways

- One 1 GW AI campus is about 5,700 to 8,300 satellites, depending on which power figure you trust.
- A full Starmind fleet would rival all the data centers on Earth today, so it is a bet on demand for AI compute in 2040, not only on rockets.
- Cooling, debris, launch rate and replacement are the hard parts, not the solar panels.
- Check which power figure a source uses (average or peak) before comparing any two numbers.

<%= render("../../_partials/post-footer.html", { url, title, tags, prevPost, nextPost }) %>
