// Fails the build if the output contains anything that must never be public:
// addresses, port numbers, internal hostnames, or words that suggest a
// credential leaked into the page. Run on dist/ (npm run check) and in CI.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2] || 'dist'

const rules = [
  ['IPv4 address', /\b(?:\d{1,3}\.){3}\d{1,3}\b/g],
  ['port-like ":<digits>"', /:[0-9]{2,5}/g],
  ['internal hostname (.ops)', /\.ops\b/gi],
  ['LAN range', /192\.168/g],
  ['private range "10."', /\b10\./g],
  ['word "password"', /password/gi],
  ['word "token"', /token/gi],
  ['word "secret"', /secret/gi],
]

function files(d) {
  return readdirSync(d).flatMap((f) => {
    const p = join(d, f)
    return statSync(p).isDirectory() ? files(p) : [p]
  })
}

let hits = 0
for (const file of files(dir)) {
  const lines = readFileSync(file, 'utf8').split('\n')
  lines.forEach((line, i) => {
    for (const [name, re] of rules) {
      for (const m of line.matchAll(re)) {
        hits++
        console.log(`${file}:${i + 1}: ${name}: "${m[0]}"`)
      }
    }
  })
}

if (hits) {
  console.error(`sanitize check: ${hits} hit(s)`)
  process.exit(1)
}
console.log(`sanitize check: clean (${files(dir).length} files)`)
