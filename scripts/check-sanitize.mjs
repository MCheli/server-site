// Fails the build if the output contains anything that must never be public:
// addresses, port numbers, internal hostnames, version numbers, or words that
// suggest a credential leaked into the page. Scripts get extra rules: no
// network calls, storage, string-to-code or HTML-string sinks, and no URLs,
// so the page's "no tracking, no third-party code" claim stays checkable.
// Run on dist/ (npm run check) and in CI.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'

const dir = process.argv[2] || 'dist'

// Every file in dist/.
const rules = [
  ['IPv4 address', /\b(?:\d{1,3}\.){3}\d{1,3}\b/g],
  ['port-like ":<digits>"', /:[0-9]{2,5}/g],
  ['internal hostname (.ops)', /\.ops\b/gi],
  ['cluster-internal name', /\.svc\b|cluster\.local|\blocalhost\b/gi],
  ['LAN range', /192\.168/g],
  ['private range "10."', /\b10\./g],
  ['version number', /\bv?\d+\.\d+\.\d+\b/g],
  ['word "password"', /password/gi],
  ['word "token"', /token/gi],
  ['word "secret"', /secret/gi],
  ['credential or vault reference', /\bop:\/\/|1password|api[ _-]?key|private key|BEGIN [A-Z ]*KEY/gi],
  ['user or host name', /\bmcheli\b|83rr|poweredge-?\d|\bnodeport\b|\bhostport\b|hostnetwork/gi],
]

// Scripts (.js) only.
const scriptRules = [
  ['URL in script', /\b(?:https?|wss?):\/\//gi],
  ['network call in script', /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|importScripts|\bimport\s*\(/g],
  ['storage or cookie in script', /localStorage|sessionStorage|indexedDB|document\.cookie/g],
  ['string-to-code in script', /\beval\s*\(|new\s+Function\b|setTimeout\s*\(\s*['"`]|setInterval\s*\(\s*['"`]/g],
  ['HTML-string sink in script', /\.innerHTML|\.outerHTML|insertAdjacentHTML|document\.write/g],
]

// HTML only: scripts must be external, same-origin files; no inline handlers.
const htmlRules = [
  // JSON-LD is a data block, never executed; build.mjs checks that it parses.
  ['inline <script> (no src)', /<script(?![^>]*\bsrc=)(?!\s+type="application\/ld\+json">)[^>]*>/gi],
  ['script from another origin', /<script[^>]*\bsrc=["']?(?:https?:)?\/\//gi],
  ['inline event handler', /\son[a-z]+\s*=\s*["']/gi],
  ['javascript: URL', /javascript:/gi],
]

function files(d) {
  return readdirSync(d).flatMap((f) => {
    const p = join(d, f)
    return statSync(p).isDirectory() ? files(p) : [p]
  })
}

let hits = 0
let scripts = 0
const all = files(dir)
for (const file of all) {
  const ext = extname(file)
  // Images are binary (og.png, the social card): no text to scan.
  if (ext === '.png') continue
  const active = [...rules]
  if (ext === '.js' || ext === '.mjs') {
    active.push(...scriptRules)
    scripts++
  }
  if (ext === '.html') active.push(...htmlRules)
  const lines = readFileSync(file, 'utf8').split('\n')
  lines.forEach((line, i) => {
    for (const [name, re] of active) {
      for (const m of line.matchAll(re)) {
        hits++
        console.log(`${file}:${i + 1}: ${name}: "${m[0]}"`)
      }
    }
  })
}

// The page loads tour.js; make sure the check actually looked at it.
if (!scripts) {
  console.log(`${dir}: no .js file found; expected tour.js to be checked`)
  hits++
}

if (hits) {
  console.error(`sanitize check: ${hits} hit(s)`)
  process.exit(1)
}
console.log(`sanitize check: clean (${all.length} files, ${scripts} script${scripts === 1 ? '' : 's'})`)
