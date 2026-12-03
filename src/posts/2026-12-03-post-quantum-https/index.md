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

You can make your website's HTTPS quantum-resistant today, usually with one config line and a software update. You don't replace TLS or buy a new certificate. You turn on a hybrid post-quantum key exchange called `X25519MLKEM768`, and every modern browser starts using it automatically.

Why bother now, years before a large quantum computer exists? Because of "harvest now, decrypt later". Anyone who records your encrypted traffic today can store it and decrypt it once a quantum computer can break today's key exchange. If your site handles anything that must stay private for years, such as logins, health data or business records, the clock is already running.

This guide covers the big picture briefly, then walks through enabling post-quantum TLS on a CDN, Caddy, nginx or Apache, and how to prove it works.

## The big picture: deadlines are now set

RSA and elliptic-curve cryptography have an official end date. NIST's final transition report, [IR 8547](https://csrc.nist.gov/pubs/ir/8547/final) (published October 27, 2026), deprecates quantum-vulnerable public-key algorithms after 2030 and disallows them after 2035. U.S. federal agencies face an earlier target of December 31, 2031, and the NSA wants national security systems quantum-resistant by 2035. Even if none of that binds you directly, your browsers, cloud providers and vendors will move on these schedules.

The replacement algorithms are standardized: ML-KEM ([FIPS 203](https://csrc.nist.gov/pubs/fips/203/final)) for key exchange, and ML-DSA ([FIPS 204](https://csrc.nist.gov/pubs/fips/204/final)) and SLH-DSA ([FIPS 205](https://csrc.nist.gov/pubs/fips/205/final)) for signatures. The [NIST post-quantum cryptography project](https://csrc.nist.gov/projects/post-quantum-cryptography) tracks the rest.

Organizations that migrate safely follow roughly the same playbook:

1. **Inventory** every place cryptography is used: TLS, VPNs, SSH, PKI, code signing, HSMs and vendor products.
2. **Prioritize by risk**: long-lived secrets and slow-to-replace hardware first.
3. **Go hybrid**: pair a classical algorithm with a post-quantum one, so you're safe if either holds.
4. **Build crypto-agility**: make algorithms a config choice, not something hard-coded.
5. **Test, then roll out gradually**, with a fallback and a rollback plan.
6. **Bring vendors along** through procurement requirements.

For a website, the highest-value first step is the TLS key exchange. NIST itself names TLS as an early priority. That's the rest of this guide.

## What actually changes in TLS

Only the key exchange changes. Your certificate stays exactly as it is. A TLS 1.3 connection does two cryptographic jobs, and they face very different quantum risks:

| Job | Today | Quantum risk | What to do now |
|---|---|---|---|
| Key exchange (keeps traffic secret) | X25519 or P-256 | Recorded traffic can be decrypted later | Enable hybrid `X25519MLKEM768` |
| Authentication (proves the server is you) | ECDSA or RSA certificate | Only matters once a quantum computer can forge signatures in real time | Keep your current certificate |

`X25519MLKEM768` combines classical X25519 with ML-KEM-768. The connection stays secure as long as either algorithm holds, which protects you if the newer algorithm or its implementation turns out to have a flaw. Chrome, Firefox, Edge and Safari already offer it. Clients that don't simply fall back to plain X25519, so nobody gets locked out.

### Why not post-quantum certificates too?

They aren't available for public websites yet. No major browser accepts an ML-DSA server certificate by default, and the CA/Browser Forum hasn't approved them for public trust. ML-DSA signatures are also large: swapping every signature in a typical handshake would push it past 10 KB. Let's Encrypt plans to use a more compact design called Merkle Tree Certificates instead, with a staging environment targeted for late 2026 and production for 2027. Be wary of anyone selling a "quantum-safe SSL certificate" for a public site today.

## Step by step: turning it on

Pick the path that matches how your site is served.

### Option A: behind a CDN

If your site sits behind Cloudflare or a similar CDN, hybrid post-quantum key exchange between visitors and the CDN edge is generally on by default. Run the check in the next section to confirm, then look at the CDN-to-origin hop separately.

### Option B: Caddy

Recent Caddy releases built with Go 1.24 or newer enable `X25519MLKEM768` by default. Update Caddy and you're done.

### Option C: nginx

nginx needs to be linked against OpenSSL 3.5 or newer, the first release with ML-KEM. Anything older (OpenSSL 3.0 through 3.4, LibreSSL, older QuicTLS builds) cannot do it, whatever the config says. Check first:

```bash
openssl version                     # need 3.5.x or newer
nginx -V 2>&1 | grep -i openssl     # what nginx was actually built against
```

Debian 13 (Trixie) ships OpenSSL 3.5. On an older long-term release, upgrade the OS, install an nginx package built against 3.5 or newer, or compile nginx with a 3.5 OpenSSL source tree.

Then set the group order in your server block:

```nginx
server {
    listen 443 ssl;
    http2 on;
    server_name example.com;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

    ssl_protocols TLSv1.2 TLSv1.3;   # post-quantum key exchange needs TLS 1.3
    ssl_ecdh_curve X25519MLKEM768:X25519:prime256v1;
}
```

On OpenSSL 3.5 the default group list already puts `X25519MLKEM768` first, so the `ssl_ecdh_curve` line is optional. What matters more is hunting down any old `ssl_ecdh_curve` or `ssl_conf_command Groups` line that lists only classical curves. It silently switches post-quantum off.

### Option D: Apache

Apache's `mod_ssl` also needs OpenSSL 3.5 or newer. Add this to your SSL virtual host or global SSL config:

```apache
SSLProtocol -all +TLSv1.2 +TLSv1.3
SSLOpenSSLConfCmd Groups X25519MLKEM768:X25519:secp256r1
```

### Test, then reload

Always test the config before reloading. If OpenSSL doesn't recognize a group name, nginx refuses to start rather than falling back per connection.

```bash
sudo nginx -t && sudo systemctl reload nginx
# Apache:
sudo apachectl configtest && sudo systemctl reload apache2
```

If you just upgraded the OpenSSL package, use `restart` instead of `reload` so the server process loads the new library.

## Verify it works

If the handshake reports `X25519MLKEM768`, you're post-quantum. There are three ways to check.

**From the command line** (your local OpenSSL must also be 3.5 or newer):

```bash
openssl s_client -connect example.com:443 -groups X25519MLKEM768 </dev/null 2>&1 | grep -i group
```

Success looks like this:

```text
Negotiated TLS1.3 group: X25519MLKEM768
```

A handshake failure means post-quantum isn't active. Also run the same command with `-groups X25519` to confirm older clients can still connect.

**In the browser:** open Chrome DevTools, go to the Security tab, and look for `X25519MLKEM768` in the connection details.

**In your logs (nginx):** record which key exchange each visitor negotiated, to watch adoption over time.

```nginx
log_format pqc '$remote_addr $ssl_protocol $ssl_curve';
access_log /var/log/nginx/pqc.log pqc;
```

## Pitfalls to avoid

Most failed rollouts come from one of these five mistakes:

- **Going post-quantum only.** Keep X25519 and P-256 as fallbacks on a public site. Forcing `X25519MLKEM768` alone locks out older browsers, bots and API clients. Reserve PQ-only for internal services where you control every client.
- **A stale curve list.** An old `ssl_ecdh_curve` or `SSLOpenSSLConfCmd Groups` line overrides OpenSSL's defaults and quietly disables post-quantum. Search your whole config, including files pulled in by `include`.
- **TLS 1.3 turned off.** Post-quantum key exchange only happens on TLS 1.3, so make sure your protocol list includes it.
- **Reloading after an OpenSSL upgrade.** A reload can leave the old library loaded. Restart the service once after upgrading OpenSSL.
- **Forgetting the back end.** A CDN protects the visitor-to-edge hop. The edge-to-origin hop, internal APIs and load balancers need the same treatment.

## Your checklist

For most sites this is an afternoon's work:

- Confirm your server or CDN supports `X25519MLKEM768` (OpenSSL 3.5 or newer, recent Caddy, or a CDN default).
- Remove or update any classical-only curve lists.
- Make sure TLS 1.3 is enabled.
- Test the config, then reload (or restart after an OpenSSL upgrade).
- Verify `X25519MLKEM768` is negotiated and plain X25519 still works.
- Keep your current certificate, and revisit when post-quantum certificates reach public CAs in 2027.
- Extend the same change to origin servers, internal APIs and load balancers.

## Takeaways

- The key exchange is the part that protects today's traffic from tomorrow's quantum computers.
- Turn it on now, and leave the certificates for later.
- Keep a classical fallback so no client is locked out.

<%= render("../../_partials/post-footer.html", { url, title, tags, prevPost, nextPost }) %>
