// Builds dist/ from src/ with no dependencies: every <!--#diagram name-->
// marker in src/index.html is replaced by diagrams/<name>.svg, inlined, so the
// diagrams render without client JavaScript and follow the page's colour
// tokens (light and dark). Static files in src/ are copied as they are.
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'src')
const diagrams = join(root, 'diagrams')
const dist = join(root, 'dist')

// Removes every match of `pattern`, repeating until the text stops changing,
// so the result cannot contain a match that removing another one put together.
function removeAll(text, pattern) {
  let before
  do {
    before = text
    text = text.replace(pattern, '')
  } while (text !== before)
  return text
}

rmSync(dist, { recursive: true, force: true })
mkdirSync(dist, { recursive: true })

const used = new Set()
let html = readFileSync(join(src, 'index.html'), 'utf8')
html = html.replace(/<!--#diagram ([a-z0-9-]+)-->/g, (_, name) => {
  used.add(name)
  const svg = removeAll(
    readFileSync(join(diagrams, `${name}.svg`), 'utf8').replace(/<\?xml[^>]*\?>\s*/, ''),
    /<!--[\s\S]*?-->\s*/g,
  ).trim()
  if (svg.includes('<!--')) {
    console.error(`diagrams/${name}.svg: unterminated comment`)
    process.exit(1)
  }
  return svg
})

const unused = readdirSync(diagrams)
  .filter((f) => f.endsWith('.svg'))
  .map((f) => f.replace(/\.svg$/, ''))
  .filter((n) => !used.has(n))
if (unused.length) {
  console.error(`diagrams not used by src/index.html: ${unused.join(', ')}`)
  process.exit(1)
}

// The JSON-LD block must parse; its dateModified is the sitemap's lastmod.
const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
if (!ldMatch) {
  console.error('src/index.html: no JSON-LD block')
  process.exit(1)
}
const ld = JSON.parse(ldMatch[1])
if (!/^\d{4}-\d{2}-\d{2}$/.test(ld.dateModified || '')) {
  console.error('JSON-LD: dateModified must be YYYY-MM-DD')
  process.exit(1)
}

// Build id: a hash of the page and every file copied with it, so it changes
// with the content and stays the same across rebuilds of the same content
// (the weekly base-image rebuild does not make visitors reload). It replaces
// every __BUILD_ID__: the <meta name="build-id"> that version-check.js
// compares with /version.json, and the ?v= on the stylesheet and scripts,
// which nginx caches for a year because a new build changes their URL.
const assets = readdirSync(src).filter((e) => e !== 'index.html').sort()
const hash = createHash('sha256').update(html)
for (const entry of assets) hash.update(`\0${entry}\0`).update(readFileSync(join(src, entry)))
const build = hash.digest('hex').slice(0, 12)
if (!html.includes('<meta name="build-id" content="__BUILD_ID__">')) {
  console.error('src/index.html: no <meta name="build-id" content="__BUILD_ID__">')
  process.exit(1)
}
html = html.replaceAll('__BUILD_ID__', build)

writeFileSync(join(dist, 'index.html'), html)
for (const entry of assets) cpSync(join(src, entry), join(dist, entry), { recursive: true })
writeFileSync(join(dist, 'version.json'), `${JSON.stringify({ build })}\n`)

// One page, one URL: the journeys and sections are anchors on it.
writeFileSync(
  join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://server.markcheli.com/</loc>
    <lastmod>${ld.dateModified}</lastmod>
  </url>
</urlset>
`,
)

// llms-full.txt: the page's text as Markdown, for AI crawlers and assistants.
// Diagrams, navigation and the tour's controls are left out; each diagram's
// figcaption stays.
const site = 'https://server.markcheli.com/'
const entities = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' }
const body = [
  /<svg[\s\S]*?<\/svg>/g,
  /<nav[\s\S]*?<\/nav>/g,
  /<a class="skip"[\s\S]*?<\/a>/g,
  /<p class="(?:tour-keys|hero-cta)">[\s\S]*?<\/p>/g,
  /<!--[\s\S]*?-->/g,
].reduce(removeAll, html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')))
const marked = body
  .replace(/<li[^>]*>(\s*<h[1-4])/g, '$1') // a step whose first child is its heading
  .replace(/<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/g, (_, n, t) => `\n\n${'#'.repeat(Number(n))} ${t}\n\n`)
  .replace(/<a\b[^>]*\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (_, href, t) => `[${t}](${href.startsWith('#') ? site + href : href})`)
  .replace(/<(strong|b)>([\s\S]*?)<\/\1>/g, '**$2**')
  .replace(/<dt>([\s\S]*?)<\/dt>\s*<dd>/g, '\n  - $1: ')
  .replace(/>\s+<(\/?(?:tr|thead|tbody|table)\b)/g, '><$1')
  .replace(/<tr>([\s\S]*?)<\/tr>/g, (row, cells) => {
    const c = [...cells.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => m[1].trim())
    const line = `| ${c.join(' | ')} |`
    return row.includes('<th') ? `\n\n${line}\n|${' --- |'.repeat(c.length)}` : `\n${line}`
  })
  .replace(/<\/li>\s*/g, '')
  .replace(/<li[^>]*>/g, '\n- ')
  .replace(/<\/?(p|div|ul|ol|li|dl|dd|article|section|header|footer|main|figure|figcaption)\b[^>]*>/g, '\n')
// Every tag left is dropped; markup that survives that (an unclosed tag or
// comment) fails the build. Entities are decoded afterwards, in one pass.
const plain = removeAll(marked, /<[^>]+>/g)
const leftover = plain.match(/<!--|<\/?[a-z]/i)
if (leftover) {
  console.error(`llms-full.txt: markup left after stripping tags: "${plain.slice(leftover.index, leftover.index + 40)}"`)
  process.exit(1)
}
const text = plain
  .replace(/&(?:lt|gt|quot|#39|amp);/g, (entity) => entities[entity])
  .split('\n')
  .map((l) => l.replace(/[ \t]+/g, ' ').replace(/\s+$/, '').replace(/^ (?=\S)/, ''))
  .join('\n')
  .replace(/^- \n+/gm, '- ')
  .replace(/\n{3,}/g, '\n\n')
  .trim()
writeFileSync(
  join(dist, 'llms-full.txt'),
  `> The full text of ${site} (diagrams omitted), generated from the page at build time. Last modified ${ld.dateModified}.\n\n${text}\n`,
)
console.log(`built dist/ (build ${build}, ${used.size} diagrams inlined, sitemap.xml, llms-full.txt, version.json)`)
