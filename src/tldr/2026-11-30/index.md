<%
	meta("../../meta.json")
	meta()
	const path = require('path');
	require(path.resolve(path.dirname(inputPath), "../../_partials/hljs-terminal.js"));
	url = url + "/tldr/" + path.basename(path.dirname(outputPath)) + "/";
%>
<%= render("../../_partials/tldr-header.html", { title, url, description: typeof description !== "undefined" ? description : "" }) %>

Three pieces this week. They share one lesson: a headline claim tells you little until you check the concrete cost. A stolen token skips the MFA you paid for, a quantum attack on lattices turns out to need more than the galaxy has, and four agents run twice as fast for twice the tokens.

## Application Security

### [How Session Token Theft Works and How CrowdStrike Stops It](https://www.crowdstrike.com/en-us/blog/how-session-token-theft-works-how-crowdstrike-stops-it/)
CrowdStrike blog

- MFA protects the sign-in, not the session after it. An adversary-in-the-middle page relays the password and MFA to the real IdP, captures the session cookie or token, and replays it with no further challenge.
- Phishing-resistant MFA (FIDO2, passkeys) stops many proxy attacks, but not tokens stolen later from a compromised device by infostealers or stolen browser files.
- Attackers are fast: SNARKY SPIDER went from account takeover to data theft in under five minutes, registering their own MFA device (Android emulators) and adding inbox rules to delete security alerts.
- Takedowns don't hold: Tycoon2FA was back to normal within days of a 330-domain seizure.
- Worth detecting: new MFA enrollments, inbox rules that delete notifications, bulk searches in SharePoint or M365, and one session used from two IPs or user agents. The product half of the post is vendor claims with no numbers.

## Cryptography

### [Post-quantum cryptography is still safe](https://blog.cloudflare.com/pq-is-still-safe/)
Cloudflare Blog

- On Nov 30 Anthropic published quantum algorithms for Module-LWE and Module-SIS, the lattice problems behind ML-KEM (key exchange) and ML-DSA (signatures).
- It's a galactic algorithm: it needs billions of logical qubits, and at deployed parameters the cost is exponential. The post cites about 2^x with x > 1000, against a 2^128 target for the smaller ML-DSA instance.
- RSA and elliptic curves will fall to a quantum computer long before this attack is practical. The standards' security margins exist to absorb results like this.
- How to read a cryptanalysis headline: separate the asymptotic result from hardware feasibility and concrete cost at real parameters. AI-assisted research changes how fast we learn a scheme's real security level, not whether it's secure.
- Cloudflare has had PQ encryption on since 2022, and 73% of human traffic to it is now post-quantum encrypted.

## AI Security

### [What Are Agent Swarms?](https://www.philschmid.de/what-are-agent-swarms)
Philipp Schmid

- A swarm runs peer agents in parallel on one goal. Instead of sub-agents that only report back to an orchestrator when done, peers post leads to a shared board mid-task and steer each other.
- Four parts: a coordinator that writes briefs (what each worker owns, what "done" means), isolated workers with their own context and git worktree, an append-only message board with @mentions, and an independent verifier that runs tests and posts fix requests.
- Idle agents park on the board at 0 tokens and wake only when mentioned. The verifier should be a different model, because parallel workers make conflicting assumptions and miss their own mistakes.
- The cost: 4 agents finish about 2x faster than 1 but use about 2x the tokens. For a one-file, two-minute task, a single agent is cheaper.
- From a security view, the board and the per-worker sandboxes are the trust boundaries: a worker only knows what peers chose to post.

<%= render("../../_partials/tldr-footer.html", { url }) %>
