import assert from 'node:assert/strict';
import { test } from 'node:test';
import { releaseTag } from './release.mjs';

test('release uses the exact title and ignores the body', () => {
  assert.equal(releaseTag('RELEASE: 0.2.0\r\n\r\nDetails', '0.2.0'), 'v0.2.0');
  for (const message of [
    'Release: 0.2.0',
    'fix\n\nRELEASE: 0.2.0',
    'RELEASE: 0.2.0 extra',
    'RELEASE: 0.2',
    'RELEASE: 00.2.0',
  ]) {
    assert.equal(releaseTag(message, '0.2.0'), null);
  }
});

test('release fails if the package version differs', () => {
  assert.throws(() => releaseTag('RELEASE: 1.0.0', '0.2.0'), /package\.json/);
});
