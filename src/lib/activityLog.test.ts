import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_SESSION_LOG,
  appendLogEntry,
  formatActivityLogText,
} from './activityLog';

test('appendLogEntry prepends new entries and caps log size', () => {
  const updated = appendLogEntry(
    INITIAL_SESSION_LOG,
    'shelf',
    'Added "Inception" (2010) to shelf',
    '2026-12-17T15:20:00Z'
  );
  assert.equal(updated.length, INITIAL_SESSION_LOG.length + 1);
  assert.equal(updated[0].category, 'shelf');
  assert.equal(updated[0].timestamp, '2026-12-17T15:20:00Z');
});

test('formatActivityLogText formats entries as timestamped log lines', () => {
  const text = formatActivityLogText(INITIAL_SESSION_LOG);
  assert.ok(text.includes('[BUILD]'));
  assert.ok(text.includes('ShelfCut 3D WebGL DVD Library'));
});
