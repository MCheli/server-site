# server-site

The static page for **server.markcheli.com**: how the home server (one Dell
R630 running single-node k3s, managed by Argo CD from MCheli/homelab-k8s) is
built, deployed, backed up, watched and secured.

Private repository. The built page is meant to be public, so it follows hard
sanitization rules (below), checked by CI on every build.

## Layout

- `src/index.html`, `src/styles.css` - the page. No scripts, no web fonts,
  nothing loaded from another origin.
- `diagrams/*.svg` - the diagrams, written by hand as SVG (diagrams as code).
  They use CSS classes (`d-node`, `d-line`, ...) defined in `styles.css`, so
  they follow light and dark mode.
- `scripts/build.mjs` - builds `dist/`: inlines each `<!--#diagram name-->`
  marker with `diagrams/<name>.svg`. No dependencies.
- `scripts/check-sanitize.mjs` - fails if `dist/` contains an IPv4 address,
  `:<digits>`, `.ops`, `192.168`, `10.`, or the words password, token or
  secret.
- `nginx/default.conf`, `Dockerfile` - nginx-unprivileged (uid 101, port 8080,
  read-only root filesystem with `/tmp` writable), health endpoint `/healthz`,
  strict CSP (`default-src 'none'`).

## Build and preview

```bash
npm run build          # dist/
npm run check          # sanitization check on dist/
npx serve dist         # or any static server
```

## Release

GitHub Actions (`.github/workflows/ci.yml`): build + sanitize check, image
build with a smoke test (read-only filesystem, `/healthz`, CSP), then on main
only publish `ghcr.io/mcheli/server-site:latest` and `:<sha>` (private
package). Argo CD Image Updater in the cluster follows the digest behind
`:latest` (MCheli/homelab-k8s `apps/server-site`). A weekly scheduled run
rebuilds on a freshly pulled base image.

## Sanitization rules (the page will be public)

No IP addresses, internal hostnames, port numbers, router details, software
version numbers, WAF rule specifics, names of credentials, vault items, users
or roles, open or unfixed security findings, or details of how the game and
media servers are exposed. Verify every claim against the infrastructure repos
before adding it.
