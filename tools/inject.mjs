// === REGISTRY-AWARE TEMPLATE INJECTION (redesign #4) ===
// One safe way to add a template to ANY bucket, addressed by its registry key
// (e.g. 'phase/SIGNAL', 'outcome/SIGNAL/partial', 'pattern/revenant'). Resolves the bucket's
// source via BUCKET_SOURCES (file + export + key-path), appends into the right array, and
// SYNTAX-CHECKS the file afterward — rolling back if the edit would break it. This replaces
// the old blind regex that assumed a single flat {PHASE:[...]} shape and could inject garbage.
//
// Usage (programmatic):  import { injectTemplate } from './inject.mjs'
//                        injectTemplate('outcome/SIGNAL/partial', 'New line with {consequence}.')
// CLI:  node tools/inject.mjs '<bucketKey>' '<template text>'

import { readFileSync, writeFileSync } from 'fs';
import { execSync } from 'child_process';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { bucketSource, getBucket } from '../data/registry.js';

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');

// Find the array literal for the last key in `path` after the `table` declaration, returning
// {open, close} source indices of its enclosing [...] via bracket counting (handles multi-line
// arrays and single-line nested ones alike).
function locateArray(src, table, path) {
  let cursor = src.indexOf(`export const ${table}`);
  if (cursor === -1) cursor = src.indexOf(`${table} =`);
  if (cursor === -1) return null;
  for (const k of path) {
    const keyRe = new RegExp(`(?:^|[^\\w])${k}\\s*:\\s*[\\[{]`, 'g');
    keyRe.lastIndex = cursor;
    const m = keyRe.exec(src);
    if (!m) return null;
    cursor = m.index + m[0].length - 1; // at the opening [ or {
  }
  if (src[cursor] !== '[') return null;  // deepest key must open an array
  // Bracket-count to the matching ].
  let depth = 0;
  for (let i = cursor; i < src.length; i++) {
    const c = src[i];
    if (c === '[') depth++;
    else if (c === ']') { depth--; if (depth === 0) return { open: cursor, close: i }; }
  }
  return null;
}

export function injectTemplate(bucketKey, template) {
  const srcInfo = bucketSource(bucketKey);
  if (!srcInfo) throw new Error(`unknown bucket: ${bucketKey}`);
  const clean = String(template).trim();
  if (clean.length < 3) throw new Error('template too short');
  if (getBucket(bucketKey).includes(clean)) return { applied: false, reason: 'duplicate' };

  const path = join(DATA_DIR, srcInfo.file);
  const before = readFileSync(path, 'utf8');
  const loc = locateArray(before, srcInfo.table, srcInfo.path);
  if (!loc) throw new Error(`could not locate array for ${bucketKey}`);

  const escaped = `'${clean.replace(/'/g, "\\'")}'`;
  const inner = before.slice(loc.open + 1, loc.close);
  const trimmed = inner.replace(/\s*$/, '');
  // Preserve the array's existing style: multi-line arrays get a new indented line; a
  // single-line array gets a comma-separated append.
  const multiline = inner.includes('\n');
  const sep = trimmed.endsWith(',') || trimmed === '' ? '' : ',';
  const addition = multiline ? `${sep}\n    ${escaped},` : `${sep} ${escaped}`;
  const after = before.slice(0, loc.open + 1) + trimmed + addition + before.slice(loc.close);

  writeFileSync(path, after);
  try {
    execSync(`node --check "${path}"`, { stdio: 'pipe' });
  } catch (e) {
    writeFileSync(path, before);  // rollback — never leave the file broken
    throw new Error(`injection broke ${srcInfo.file}; rolled back. ${e.message}`);
  }
  return { applied: true, file: srcInfo.file };
}

// CLI
if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , key, ...rest] = process.argv;
  if (!key || !rest.length) { console.error("usage: node tools/inject.mjs '<bucketKey>' '<template>'"); process.exit(1); }
  const r = injectTemplate(key, rest.join(' '));
  console.log(r.applied ? `Injected into ${key} (${r.file}).` : `Skipped (${r.reason}).`);
}
