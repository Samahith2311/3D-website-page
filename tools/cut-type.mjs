// Turns the two open-licence WOFF2 fonts into small outline files.
// Every letter in the scene is real geometry, so the browser needs outlines and metrics, not a font parser.
// Run with: npm run cut-type
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import opentype from 'opentype.js'
import wawoff2 from 'wawoff2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'public', 'type')

const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')
const CHARS = [...new Set(ASCII + '’‘“”…–×°')]

const FACES = [
  { id: 'burin', pkg: '@fontsource/bona-nova', file: 'bona-nova-latin-700-normal.woff2' },
  { id: 'router', pkg: '@fontsource/national-park', file: 'national-park-latin-500-normal.woff2' },
]

const n = (v) => String(Math.round(v))

function outline(glyph) {
  // One string per glyph: M/L take 2 numbers, Q takes 4, C takes 6, Z closes the contour.
  const parts = []
  for (const c of glyph.path.commands) {
    if (c.type === 'M' || c.type === 'L') parts.push(`${c.type}${n(c.x)} ${n(c.y)}`)
    else if (c.type === 'Q') parts.push(`Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}`)
    else if (c.type === 'C') parts.push(`C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}`)
    else parts.push('Z')
  }
  return parts.join('')
}

fs.mkdirSync(out, { recursive: true })

for (const face of FACES) {
  const dir = path.join(root, 'node_modules', face.pkg)
  const sfnt = await wawoff2.decompress(fs.readFileSync(path.join(dir, 'files', face.file)))
  const bytes = Uint8Array.from(sfnt)
  const font = opentype.parse(bytes.buffer)

  const glyphs = {}
  const present = []
  for (const ch of CHARS) {
    const glyph = font.charToGlyph(ch)
    if (!glyph || glyph.index === 0) {
      console.warn(`${face.id}: no glyph for ${JSON.stringify(ch)}`)
      continue
    }
    glyphs[ch] = [Math.round(glyph.advanceWidth), outline(glyph)]
    present.push([ch, glyph])
  }

  const kern = {}
  for (const [a, ga] of present) {
    for (const [b, gb] of present) {
      const k = Math.round(font.getKerningValue(ga, gb))
      if (Math.abs(k) >= 4) kern[a + b] = k
    }
  }

  const cap = font.charToGlyph('H').getMetrics().yMax
  const x = font.charToGlyph('x').getMetrics().yMax
  const data = {
    name: font.names.fullName?.en ?? face.id,
    upm: font.unitsPerEm,
    ascender: font.ascender,
    descender: font.descender,
    cap,
    x,
    glyphs,
    kern,
  }
  const file = path.join(out, `${face.id}.json`)
  fs.writeFileSync(file, JSON.stringify(data))
  fs.copyFileSync(path.join(dir, 'LICENSE'), path.join(out, `${face.id}-LICENSE.txt`))
  console.log(
    `${face.id}: ${data.name}, ${present.length} glyphs, ${Object.keys(kern).length} kerning pairs, ` +
      `cap ${cap}/${data.upm}, ${(fs.statSync(file).size / 1024).toFixed(1)} kB`,
  )
}
