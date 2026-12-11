// INC-102: renders the PNG app icons (install icons, maskable icon, Apple touch icon) from the
// ClubConnect mark in public/favicon.svg. Run after a logo change: node tools/make-app-icons.mjs
import { chromium } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const out = new URL('../public/icons/', import.meta.url)
const favicon = await readFile(new URL('../public/favicon.svg', import.meta.url), 'utf8')
// The mark without its rounded background, to place on a full-bleed square.
const mark = favicon.replace(/<title>.*?<\/title>/, '').replace(/<rect[^>]*\/>/, '').replace(/<svg[^>]*>/, '').replace('</svg>', '')
const BRAND = '#6366F1'

const rounded = (size) => favicon.replace(/width="32" height="32"/, `width="${size}" height="${size}"`)
// Full-bleed square; the mark fills `scale` of it (maskable icons keep their content in the middle 80%).
const fullBleed = (size, scale) => {
  const offset = (32 - 32 / scale) / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${offset} ${offset} ${32 / scale} ${32 / scale}"><rect x="${offset}" y="${offset}" width="${32 / scale}" height="${32 / scale}" fill="${BRAND}"/>${mark}</svg>`
}

const icons = [
  ['icon-192.png', 192, rounded(192)],
  ['icon-512.png', 512, rounded(512)],
  ['icon-maskable-512.png', 512, fullBleed(512, 0.8)],
  ['apple-touch-icon.png', 180, fullBleed(180, 0.9)],
]

const browser = await chromium.launch()
const page = await browser.newPage({ deviceScaleFactor: 1 })
for (const [name, size, svg] of icons) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`)
  await page.locator('svg').screenshot({ path: fileURLToPath(new URL(name, out)), omitBackground: true })
  console.log(`wrote public/icons/${name} (${size}x${size})`)
}
await browser.close()
