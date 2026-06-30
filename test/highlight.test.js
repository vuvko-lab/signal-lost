// Regression — highlightLogText must not mangle its own span attributes when a line mixes
// a [TAG] with quoted speech (the leaked `hl-tag">` bug seen in M1/M2 screenshots).
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, clear() {} };
const { highlightLogText } = await import('../ui/ui.js');

// A well-formed fragment has balanced <span ...> ... </span> and no stray `class="` leak
// outside an opening tag.
function assertWellFormed(html) {
  const opens = (html.match(/<span\b/g) || []).length;
  const closes = (html.match(/<\/span>/g) || []).length;
  assert.equal(opens, closes, `unbalanced spans in: ${html}`);
  // No `hl-xxx">` appearing without a preceding `class="` on the same tag (the mangle).
  assert.doesNotMatch(html, /(^|[^"])hl-[a-z]+">/);
}

test('highlightLogText: [TAG] with quoted speech stays well-formed', () => {
  const out = highlightLogText(`[ELEGY] All nodes report: 'Path recalculated.'`);
  assertWellFormed(out);
  assert.match(out, /hl-tag">\[ELEGY\]/);
});

test('highlightLogText: bracket tag + stat + vessel does not break', () => {
  const out = highlightLogText(`[OBJECTIVE SECURED] HEXA-4 — hull 7/10.`);
  assertWellFormed(out);
});

test('highlightLogText: double-quoted speech wraps without corrupting attributes', () => {
  const out = highlightLogText(`[MESH] "Monitoring." said the unit.`);
  assertWellFormed(out);
});
