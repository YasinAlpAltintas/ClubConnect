// INC-60: fail the build when the gzipped frontend bundle grows past its budget.
// Usage (after `npm run build`): node tools/check-bundle-size.mjs
//
// Baseline: 188,048 bytes gzipped (Node gzip, level 9), measured on develop 9704bfd, just before the Settings & themes work
// (INC-51 to INC-59). The story allows at most ~40 KB growth, so the budget is 188,048 + 40,960 bytes.
// Raise the budget only on purpose, in a reviewed change, and note why here.
// 2026-12-18: raised by 60 KB (to 100 KB growth) at the product owner's request, to make room for the
// Sprint 7 and 8 features (club details and logo, meetings, notifications, announcements, approvals).
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const BASELINE_BYTES = 188_048
const ALLOWED_GROWTH_BYTES = 100 * 1024
const BUDGET_BYTES = BASELINE_BYTES + ALLOWED_GROWTH_BYTES

const assetsDir = join(import.meta.dirname, '..', 'dist', 'assets')
let files
try {
  files = readdirSync(assetsDir).filter((name) => name.endsWith('.js') || name.endsWith('.css'))
} catch {
  console.error(`No build found in ${assetsDir}. Run "npm run build" first.`)
  process.exit(1)
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`
let total = 0
for (const name of files) {
  const size = gzipSync(readFileSync(join(assetsDir, name)), { level: 9 }).length
  total += size
  console.log(`${name.padEnd(32)} ${kb(size).padStart(10)} gzipped`)
}

const growth = total - BASELINE_BYTES
console.log(`\nTotal ${kb(total)} gzipped · ${growth >= 0 ? '+' : ''}${kb(growth)} since the baseline · budget ${kb(BUDGET_BYTES)}`)
if (total > BUDGET_BYTES) {
  console.error(`Bundle is ${kb(total - BUDGET_BYTES)} over budget.`)
  process.exit(1)
}
