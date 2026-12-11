# server-site

The static page for **server.markcheli.com**: how the home server (one Dell
R630 running single-node k3s, managed by Argo CD from a private GitOps repo) is
built, deployed, backed up, watched and secured. It is for anyone curious how
one person runs a small production setup at home, and for reviewers who want
the decisions and the threat model, not just a list of tools.

The page is public, and so is this repository, so it follows hard
sanitization rules (below), checked by CI on every build. MIT licensed
(`LICENSE`).

## Layout

- `src/index.html`, `src/styles.css` - the page. No web fonts, nothing loaded
  from another origin.
- `src/tour.js` - the guided tour (vanilla JS, no dependencies, no network,
  no storage, no HTML strings). It reads the walkthrough steps from the page's
  own `<ol class="steps">` lists, which are what visitors without JavaScript
  see, and animates `diagrams/tour-map.svg`: highlights, a packet along the
  edges, a camera per step. Autoplays only while in view, never with
  `prefers-reduced-motion`. Also: section-nav highlight and scroll reveal.
- `src/version-check.js` - loads a new deploy: compares the page's
  `<meta name="build-id">` with `/version.json` (fetched `no-store`) when the
  tab becomes visible, on a back/forward restore, on focus and every 5 minutes
  while visible (at most once per 30 s), and reloads if they differ, unless
  the visitor is typing in a field (then at the next visible moment). A
  sessionStorage guard allows one reload per new build per 5 minutes. Its
  only request is `/version.json`; it is the one script allowed `fetch` and
  sessionStorage.
- Build id and caching: `scripts/build.mjs` hashes the page and its files
  into a 12-character build id, stamps it into the meta tag and as `?v=` on
  the stylesheet and scripts, and writes `version.json` (`{"build": ...}`).
  nginx serves the page `no-cache`, `?v=` assets for a year (`immutable`) and
  `version.json` `no-store`. The id depends on content only, so a rebuild of
  the same content (the weekly base-image run) does not make visitors reload.
  Every Cache-Control value also carries `no-transform`, so Cloudflare does
  not inject its Web Analytics beacon (which the CSP would block).
- `diagrams/*.svg` - the diagrams, written by hand as SVG (diagrams as code).
  They use CSS classes (`d-node`, `d-line`, ...) defined in `styles.css`, so
  they follow light and dark mode. In `tour-map.svg`, nodes are
  `<g class="t-node" id="tm-n-NAME">` and edges `<path class="t-edge"
  id="tm-e-NAME">`; a step's `data-nodes` / `data-path` (`<NAME` = reverse)
  / `data-state` refer to them.
- `scripts/build.mjs` - builds `dist/`: inlines each `<!--#diagram name-->`
  marker with `diagrams/<name>.svg`, checks that the JSON-LD block in `<head>`
  parses, and generates `sitemap.xml` (lastmod = the JSON-LD `dateModified`)
  and `llms-full.txt` (the page's text as Markdown, diagrams left out). No
  dependencies.
- Search and AI crawlers: `<head>` carries the canonical URL, Open Graph and
  Twitter card tags and a schema.org `TechArticle` (JSON-LD, a data block the
  CSP never executes). `src/robots.txt` allows every crawler, AI ones named
  explicitly; `src/llms.txt` (llmstxt.org) links the page's sections;
  `src/og.png` is the 1200x630 social card. When the page's content changes,
  bump `dateModified` in the JSON-LD.
- `scripts/check-sanitize.mjs` - fails if `dist/` contains an IPv4 address,
  `:<digits>`, `.ops`, cluster-internal names, `192.168`, `10.`, a version
  number, the words password, token or secret, or credential/vault/user
  references. Scripts additionally may not contain URLs, network calls,
  storage or cookies, eval, or HTML-string sinks (version-check.js may only
  `fetch('/version.json', ...)` and use sessionStorage); HTML may not contain inline
  scripts, scripts from another origin or inline event handlers.
- `nginx/nginx.conf`, `nginx/default.conf`, `Dockerfile` - official nginx stable,
  run unprivileged (uid 101, port 8080, pid and temp files in `/tmp`,
  read-only root filesystem with `/tmp` writable), health endpoint `/healthz`,
  strict CSP (`default-src 'none'; script-src 'self'; connect-src 'self'`, no
  inline script or eval, Trusted Types required).
- `review/REVIEW.md` - the review rounds (skeptical SRE and security reads)
  and what changed because of them.

## Build and preview

Node is pinned in `.nvmrc` (use `nvm use` or `fnm use`) and pnpm in
`package.json` (`packageManager`; `corepack enable` or pnpm 10 picks it up).
There are no dependencies, so setup only checks the lockfile.

```bash
make setup             # pnpm install --frozen-lockfile
make build             # dist/  (pnpm build)
make check             # sanitization check on dist/  (pnpm check)
make dev               # build, then serve dist/ on http://localhost:8000
make image             # the production image, as CI builds it
```

## Release

GitHub Actions (`.github/workflows/ci.yml`): build + sanitize check, image
build with a smoke test (read-only filesystem, `/healthz`, CSP), then on main
only publish `ghcr.io/mcheli/server-site:latest` and `:<sha>` (private
package). Argo CD Image Updater in the cluster follows the digest behind
`:latest` (`apps/server-site` in the GitOps repo). A weekly scheduled run
rebuilds on a freshly pulled base image.

Preview: a push to the `polish` branch publishes `:preview` and
`:preview-<sha>` only (job `preview`), which a LAN-only preview Deployment
(`apps/server-site-preview`) follows. Merging to main is what
changes the public page.

## Sanitization rules

No IP addresses, internal hostnames, port numbers, router details, software
version numbers, WAF rule specifics, names of credentials, vault items, users
or roles, open or unfixed security findings, or details of how the game and
media servers are exposed. Verify every claim against the infrastructure repos
before adding it.

## Related

- [83rr-poweredge](https://github.com/MCheli/83rr-poweredge): the server's host
  config (backups, UPS shutdown, firewall guards, cron) that the page describes.
- [83rr-control](https://github.com/MCheli/83rr-control): the LAN status and
  control page for the same cluster.
- [knowledge](https://github.com/MCheli/knowledge) and
  [mcp-oauth](https://github.com/MCheli/mcp-oauth): the notes reader and the
  connector sign-in the page mentions.

Built by [Mark Cheli](https://markcheli.com) ([homelab project](https://www.markcheli.com/projects#homelab)).
