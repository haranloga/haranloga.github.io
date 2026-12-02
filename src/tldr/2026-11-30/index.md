<%
	meta("../../meta.json")
	meta()
	const path = require('path');
	require(path.resolve(path.dirname(inputPath), "../../_partials/hljs-terminal.js"));
	url = url + "/tldr/" + path.basename(path.dirname(outputPath)) + "/";
%>
<%= render("../../_partials/tldr-header.html", { title, url, description: typeof description !== "undefined" ? description : "" }) %>

## Application Security

### [How Session Token Theft Works and How CrowdStrike Stops It](https://www.crowdstrike.com/en-us/blog/how-session-token-theft-works-how-crowdstrike-stops-it/)
CrowdStrike blog

- CrowdStrike explains that a stolen session cookie or token lets an attacker act as a user who has already signed in, skipping the password and MFA.
- Adversary-in-the-middle pages relay the login to the real identity provider and capture the session; phishing-resistant MFA helps, but not against tokens stolen later from a compromised device.
- Attackers move fast: SNARKY SPIDER went from account takeover to data theft in under five minutes, and Tycoon2FA was back within days of a takedown.
- Their answer is Falcon Seraphic, which protects the session in the browser employees already use.

## Cryptography

### [Post-quantum cryptography is still safe](https://blog.cloudflare.com/pq-is-still-safe/)
Cloudflare Blog

- Cloudflare's view on Anthropic's new quantum algorithms for Module-LWE and Module-SIS, the lattice problems behind ML-KEM and ML-DSA: no practical threat.
- The attack needs billions of logical qubits, and at deployed parameters its cost is exponential, more than the resources in our galaxy.
- The standards have security margins for this; AI-assisted research changes how fast we learn a scheme's real strength, not whether it is secure.

## AI Security

### [What Are Agent Swarms?](https://www.philschmid.de/what-are-agent-swarms)
Philipp Schmid

- Philipp Schmid describes swarms as peer agents working in parallel on one goal, sharing leads on a common message board instead of reporting only to an orchestrator.
- The parts: a coordinator that writes briefs, isolated workers with their own context and worktree, an append-only board, and an independent verifier.
- The cost: 4 agents finish about 2x faster than 1 but use about 2x the tokens, so small tasks are better left to a single agent.

<%= render("../../_partials/tldr-footer.html", { url }) %>
