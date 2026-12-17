# Review rounds: the polish branch

Each round reads the built page as someone deciding whether the author knows
what he's talking about, lists every nitpick, and records the fix. Claims were
checked against MCheli/homelab-k8s (main, 2026-12-07) and
MCheli/83rr-poweredge (origin/main, 2026-12-07). This file is not part of
`dist/` and is never served.

Sources used most: homelab-k8s `README.md`, `docs/postgres.md`,
`docs/ports.md`, `argocd/image-updater-values.yaml`, `apps/*/networkpolicy.yaml`,
`apps/edge/`, `apps/ntfy/server.yml`; 83rr-poweredge `CLAUDE.md`,
`docs/offsite-backup.md`, `docs/BACKUP_RESTORE.md`, `docs/OBSERVABILITY.md`,
`infrastructure/cron/crontab`, `scripts/backup.sh`; PersonalWebsite
`content/services.json`, `content/projects.json`.

---

## Round 1: a skeptical SRE

| # | Nitpick | Verdict | Change |
|---|---|---|---|
| 1 | "Nothing is configured by hand on the cluster" while the Access section says credentials are created directly in the cluster. A contradiction a reader will spot. | Real | Architecture now names the one exception (credentials). Hero says the cluster's *desired state* lives in git, not "changes only through git". |
| 2 | "Git only" tile overstates: the backup jobs, certificate renewal for home-only sites and the UPS software are host files installed by hand. | Real | Tile scoped to *cluster* changes. New Limits card "Some upkeep happens outside the cluster" says so plainly. |
| 3 | "Three copies of the data" — the media library is in neither backup. | Real (verified: `/storage/media` excluded from NAS and off-site) | Tile says "the apps' data"; the media exclusion is stated in "What runs on it" and in the backup journey. |
| 4 | The weekly "restore test" restores one dump file and one file block and compares checksums. That proves the copy is readable, not that a dump loads. | Real | Step renamed "read back"; a "What it proves" note says exactly that, and points to the full restores (row counts compared) done for every database during the move. Data section bullet renamed "Read-back tests". |
| 5 | Image Updater writes the digest to the Argo CD Application (write-back `argocd`), not to git. A GitOps purist will ask what git says is running. | Real trade-off | Added to the "Images that update themselves" decision: git says which tag an app follows, not which build is running; chosen over a bot commit per build. |
| 6 | Nightly logical dumps mean up to a day of database changes can be lost. Not mentioned. | Real (`docs/postgres.md`: "up to 24 h of loss") | Limits card "Up to a day of database changes", with why that is acceptable here. |
| 7 | Monitoring runs on the box it monitors; Uptime Kuma probes from inside the house. Who notices the house going dark? | Real (`OBSERVABILITY.md` "Off-host probe" is listed as not built) | Limits card "The monitoring lives in the house" and the alert journey's last step say so. No claim of external monitoring anywhere. |
| 8 | Draft step "a smoke test" and "linters" for every app's CI. Only some app repos are known to smoke-test. | Overclaim | Step now says the PR runs the tests and builds the image; the control is that nothing is published from a pull request. |
| 9 | Draft: "the image that is tested is the image that ships". The release job rebuilds (with cache), so it is not literally the same artifact. | Overclaim | Removed. Claim is now "tagged with the commit it was built from". |
| 10 | Draft: "nothing is built on the server". A few images (the edge nginx, the notes sync client, the connector) are built on the server into a local registry. | False | Removed. |
| 11 | Draft control "metrics endpoints answer only inside the cluster". kube-state-metrics has a home-network door. | False | Control is now "Prometheus and the dashboards answer only on the home network". |
| 12 | "Probes on every Deployment" — not verified for the game servers and sync clients. | Unverified | "Readiness and liveness probes on each app" (the app pattern requires them). |
| 13 | Request journey intro said "six hops and three trust boundaries". Counting the steps: five hops each way, four boundaries (Internet→Cloudflare, Cloudflare→home, home→cluster, cluster→data). | Wrong count | Fixed. |
| 14 | "Every request leaves a trace": successful health checks are dropped before indexing. | Pedantic but true | "Requests leave a trace". |
| 15 | Timings and numbers. | Verified | Dumps 1.30 a.m. UTC (`docs/postgres.md`), NAS 2 a.m. and off-site 5 a.m. (crontab), NAS 7/4/3 snapshots (`backup.sh`), off-site 7/4/6 and Sunday 5% check + restore test (`offsite-backup.md`), heartbeat monitors 26 h / 30 h, dump-age alert 26 h, Image Updater default 2-minute interval, pod-not-ready rule 5 min, Prometheus 15 s scrape / 30 days, logs 90 days, rollout test 341 requests. Times written as "1.30 a.m." because the sanitize check refuses `:<digits>`. |
| 16 | "16 cores and 128 GB". | Sourced | From PersonalWebsite `services.json` (host block). Not re-measured on the box. |

## Round 2: a security engineer

| # | Nitpick | Verdict | Change |
|---|---|---|---|
| 1 | The page now ships JavaScript. What runs, from where, and can it be abused? | Needed an answer | CSP: `script-src 'self'`, no `'unsafe-inline'`, no `'unsafe-eval'`, plus `require-trusted-types-for 'script'; trusted-types 'none'` (the script never writes HTML, so no policy is needed). `Cross-Origin-Resource-Policy: same-origin` added. The sanitize check now fails on URLs, network calls, storage/cookies, eval-like calls and HTML-string sinks in any `.js`, and on inline scripts, foreign script origins and inline handlers in HTML. CI smoke test asserts the CSP on the page, the script and the stylesheet, and fails on any `unsafe-*`, `https:` or `*` source. Page text updated: "scripts from this site only (one small file that runs the guided tour, no third-party code and no tracking)". |
| 2 | Footer draft said "No cookies". Cloudflare can set its own bot-management cookies on proxied sites. | Unprovable claim | Now "No analytics, tracking or third-party code", which is about this page's own files and is enforced by the check. |
| 3 | "The house only sees requests that passed Cloudflare's filters" would imply the origin accepts nothing but Cloudflare. The page should not claim network-level origin lockdown. | Overclaim (draft) | Wording is "Cloudflare soaks up most of the open internet's noise". No claim that Cloudflare hides the home address either (a DNS-only game hostname exists). |
| 4 | Rate limits: a reader who knows nginx behind Cloudflare will ask whether limits key on the visitor or on Cloudflare's address. | Worth not overclaiming | The page mentions rate limits only as per-location configuration (Decisions), never per visitor. Follow-up filed (Tasks, source server-site-polish). |
| 5 | "Strict TLS" — is that real Full (strict), i.e. Cloudflare verifies the origin certificate? | Verified | Cloudflare origin certificate + Full (strict) per 83rr-poweredge `CLAUDE.md`. Step 2 explains what strict means. |
| 6 | Demo isolation: "a demo cannot reach any device on the home network". | Verified | Demo egress allows its own DB, DNS and `0.0.0.0/0` except private ranges; the database policies use same-namespace pod selectors, so another namespace's app cannot match. |
| 7 | Phone push: does alert text pass through a third party? | Verified | ntfy `upstream-base-url` forwards only poll requests (message id); the phone fetches the text from the server. Step 5 of the alert journey says so. |
| 8 | "Argo CD reads the repo with a read-only deploy key". | Verified | homelab-k8s `docs/runbook.md`. |
| 9 | House transcriber: a privacy-minded reader will ask what is recorded and who controls it. | Judgement call | Described as speech turned into a private journal, only while a Home Assistant switch is on. No camera names, no counts, no storage details. Flagged for Mark: keep or drop this line before going public. |
| 10 | Exposure details. | Checked | No ports, addresses, internal hostnames, versions, NodePort/hostPort wording or router specifics. The draft's "router passes only web traffic" line was replaced by "the cluster's internal service ports are not reachable from the internet". Game and media servers: names only. The sanitize check gained rules for versions (`x.y.z`), cluster-internal names, credential/vault references and user/host names. |
| 11 | Links. | Checked | Only public pages the personal site already links: www, Cookbook (recipes are public) and the three demos. Tasks, Tallied and Knowledge sign-in pages, the connector, file sync, media, the status page admin and every home-only tool are not linked. |
| 12 | "Admin hostnames from outside get nothing". They get a refusal; "nothing" is loose. | Pedantic | "is simply refused". |

## Round 3: voice, fluff and "does he know what he's talking about"

| # | Nitpick | Verdict | Change |
|---|---|---|---|
| 1 | Headline "run with production habits" could read as hype. | Kept, but earned | Every habit it implies is shown with evidence on the page: readiness-gated rollouts with a measured test, restore drills, alert paths fired on purpose, written limits. If it still feels too strong, the fallback is the old "How my home server is built". |
| 2 | Aphorisms pile up ("a hope, not a backup", "silence is an alert too", "deploys become a non-event"). | Some | Kept one aphorism per journey at most; everything else is plain statement. |
| 3 | Repeated words: "careful", "boring", "simply". | Minor | Trimmed to one each in prose. |
| 4 | Terminology a DBA might poke: "Postgres cluster" (CloudNativePG's Cluster, an instance set, not many machines). | Clarified | Always "its own Postgres cluster, run by the CloudNativePG operator". |
| 5 | "Kubernetes forwards the request only to a pod whose readiness probe passes" — the edge proxies to the Service; kube-proxy only lists ready endpoints. | Accurate | Kept. |
| 6 | "The old pod is taken out of the Service, waits a few seconds" — endpoint removal and preStop run concurrently; the preStop sleep is what gives in-flight requests time. | Accurate enough | Kept; the Delivery section names the short pause before shutdown. |
| 7 | Hero list and "What runs on it" must not drift into a CV. | OK | Plain one-line descriptions, no adjectives about quality. |
| 8 | The guided tour could feel like a gimmick if it hides the content. | Addressed | The steps are real HTML lists (readable without JavaScript, by screen readers, in print). The player autoplays only in view, pauses on any manual step, never autoplays with reduced motion, and keeps keyboard control (arrows, space, tabs). |
| 9 | "about the size of an image" for the script is vague. | Vague | "under 20 KB, no libraries" (measured 18 KB unminified). |

## Round 4: the rendered page (screenshots, desktop light/dark, phone, no JS)

| # | Nitpick | Change |
|---|---|---|
| 1 | Desktop: caption panel fell below the fold under a tall map. | Wide screens put map and caption side by side; controls sit at the top of the caption. |
| 2 | The "new version" pod showed faintly in every step. | Hidden unless a rollout step is active. |
| 3 | Full-page captures showed blank sections (scroll reveal). | Reveal only applies to content that starts below the fold; print forces everything visible. |
| 4 | "What runs on it" grid left an empty cell. | Home automation card spans two columns on wide screens. |
| 5 | Phone: the full map is unreadable at 390 px. | The camera frames each step at a readable scale; without JavaScript the map scrolls sideways like the other diagrams and the steps read as text. |

## Round 5: portfolio update, 2026-12-17 (self-hosted CI, agents on the cluster, alert responder)

Each new claim was checked against the GitOps repo, the host repo, the control page's code and its live dispatcher status before it went in; then one skeptical read.

| # | Nitpick | Verdict | Change |
|---|---|---|---|
| 1 | "16 cores" was copied from the personal site, never measured (round 2, #16). | Wrong | The host reports 56 logical CPUs on two Xeon processors: "two Xeon processors (56 threads)". |
| 2 | Runner pods "reach nothing else at home" ignores the in-cluster Docker Hub cache they are allowed to reach. | Overclaim | Both places now name the image cache as the one exception. |
| 3 | "Every incident ends with a written answer": the dispatcher has hourly and daily caps and skips stale incidents. | Overclaim | "usually starts within a couple of minutes"; "the incident gets a written answer". |
| 4 | "Each session runs on the server": scheduled and chat sessions can still be sent to the Mac mini. | Overclaim | "By default each session runs on the server". |
| 5 | "Costs nothing per minute": the server's power is not free. | Vague | "uses no paid build minutes". |
| 6 | "Up to a day of database changes" (round 1, #6) is out of date: the apps in daily use dump every four hours and go off-site at the same pace. | Stale | Limit, data section, backups diagram and tour step updated; demos stay nightly. |
| 7 | "Installed by hand" for host upkeep: newer host jobs arrive through a reviewed, self-applying path. | Stale | Limit card says which is which. |
| 8 | Running CI on the same box is a real cost, not only a feature. | Missing | New limit card "CI shares the machine with the apps". |
| 9 | Games portal (added once the site was finished and its repo public): "can only switch them on or off" checked against the cluster's roles (pinned to the two Deployments, get and scale), the admission policy (replicas 0 or 1 only) and Argo CD ignoring replicas for both games. | Sourced | Kept; the GitHub link was dropped because the sanitize gate refuses the account name. |
