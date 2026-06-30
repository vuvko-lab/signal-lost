#!/usr/bin/env node
// Remove duplicate template strings from the split data/ content files.
// Normalizes whitespace before comparing; preserves first occurrence; resets at array
// boundaries so identical lines in different arrays are kept. (Content now lives in
// data/<theme>.js, not the re-export-only index.js — see the restructure.)

import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, '..', 'data');

// Skip files with no prose template arrays (avoids touching the aggregator / pure-rules / registry).
const SKIP = new Set(['index.js', 'rules.js', 'registry.js']);
const files = readdirSync(dataDir).filter(f => f.endsWith('.js') && !SKIP.has(f));

let total = 0;
for (const file of files) {
  const path = join(dataDir, file);
  const lines = readFileSync(path, 'utf8').split('\n');
  const out = [];
  const seen = new Set();
  let removed = 0;

  for (const line of lines) {
    // Reset at array boundaries (a closing ] or a `key: [` opener).
    if (/^\s*\]/.test(line) || /^\s*[\w'"]+:\s*\[/.test(line)) {
      seen.clear();
      out.push(line);
      continue;
    }
    // A single-quoted/double-quoted template-string line.
    if (/^\s*['"]/.test(line)) {
      const normalized = line.trim().replace(/\s+/g, ' ');
      if (seen.has(normalized)) { removed++; continue; }
      seen.add(normalized);
    }
    out.push(line);
  }

  if (removed > 0) {
    writeFileSync(path, out.join('\n'));
    console.log(`  ${file}: removed ${removed}`);
    total += removed;
  }
}

console.log(total > 0 ? `Removed ${total} duplicate templates across data/.` : 'No duplicates found.');
