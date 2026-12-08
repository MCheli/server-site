# Review media for the `polish` branch

Captured 2026-12-07 with Playwright (system Chrome, headless) against a local
static server of the `polish` build, served with the production CSP. No
console or CSP errors in any capture. Not for main; this branch only holds
pictures.

| File | What |
|---|---|
| `desktop-light-full.png` | Whole page, 1280 px wide, light mode |
| `desktop-dark-full.png` | Whole page, 1280 px wide, dark mode |
| `mobile-full.png` | Whole page, 390 px wide (2x), light mode |
| `nojs-full.png` | Whole page with JavaScript off: static map, every step as text |
| `request-walkthrough.gif` | 28 s of the "A page request" walkthrough playing (overview + 6 steps), 900 px wide, about 1.5 MB. Assembled from Playwright frames with Pillow (about 5 frames a second), since ffmpeg was not available to the session |
| `step-0-overview.png` … `step-6.png` | One still per step of the same walkthrough |
| `mobile-tour-2.png` | The tour on a phone, step 2: the camera frames the step at a readable size |
