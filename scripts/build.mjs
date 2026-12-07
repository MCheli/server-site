// Builds dist/ from src/ with no dependencies: every <!--#diagram name-->
// marker in src/index.html is replaced by diagrams/<name>.svg, inlined, so the
// diagrams render without client JavaScript and follow the page's colour
// tokens (light and dark). Static files in src/ are copied as they are.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'src')
const diagrams = join(root, 'diagrams')
const dist = join(root, 'dist')

rmSync(dist, { recursive: true, force: true })
mkdirSync(dist, { recursive: true })

const used = new Set()
let html = readFileSync(join(src, 'index.html'), 'utf8')
html = html.replace(/<!--#diagram ([a-z0-9-]+)-->/g, (_, name) => {
  used.add(name)
  const svg = readFileSync(join(diagrams, `${name}.svg`), 'utf8')
    .replace(/<\?xml[^>]*\?>\s*/, '')
    .replace(/<!--[\s\S]*?-->\s*/g, '')
    .trim()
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

writeFileSync(join(dist, 'index.html'), html)
for (const entry of readdirSync(src)) {
  if (entry !== 'index.html') cpSync(join(src, entry), join(dist, entry), { recursive: true })
}
console.log(`built dist/ (${used.size} diagrams inlined)`)
