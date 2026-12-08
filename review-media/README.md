# Review media for the `polish` branch

Captured 2026-12-07 with Playwright (system Chrome, headless) against a local
static server of the `polish` build, served with the production CSP. No
console or CSP errors in any capture. Not for main; this branch only holds
pictures.

| File | What |
|---|---|
| `desktop-light-full.png` | Whole page, 1280 px wide, light mode |
| `desktop-dark-full.png` | Whole page, 1280 px wide, dark mode |
| `mobile-full.png` | Whole page, 390 px wide (2x), light mode. Captured in three slices and joined with Pillow, because Chrome repeats content past about 16,000 device pixels |
| `hero.png` | One viewport (1280 × 800, light) of the hero |
| `whats-on-it.png` | One viewport (1280 × 800, light) of "What runs on it" |

The full-page, hero and "What runs on it" shots were retaken after House
transcriber was removed from the app list. Before each full-page capture the
page is scrolled top to bottom (400 px every 150 ms), then back to the top, so
the scroll reveal has run everywhere; no `.pre-reveal` element was left in any
of them.
| `nojs-full.png` | Whole page with JavaScript off: static map, every step as text |
| `request-walkthrough.gif` | 28 s of the "A page request" walkthrough playing (overview + 6 steps), 900 px wide, about 1.5 MB. Assembled from Playwright frames with Pillow (about 5 frames a second), since ffmpeg was not available to the session |
| `step-0-overview.png` … `step-6.png` | One still per step of the same walkthrough |
| `mobile-tour-2.png` | The tour on a phone, step 2: the camera frames the step at a readable size |

## WAF and load balancer (2026-12-08, polish at b6144ca)

Playwright (system Chrome, headless, 1280 × 800) against the local build served
with the production CSP. No console or CSP errors; all four journeys stepped
through with nodes and edges lit on every step.

| File | What |
|---|---|
| `waf-tour-step1.png` | Tour, "A page request" step 1: Cloudflare with its WAF and proxy |
| `waf-tour-edge.png` | Tour, step 3: the edge nginx as the L7 load balancer, Service hop labelled |
| `waf-architecture.png` | "Inside the server" containers diagram |
| `waf-trust.png` | Trust-boundaries diagram |
