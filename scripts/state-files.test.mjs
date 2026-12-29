import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import stateFiles from '../electron/main/state-files.cjs';

const envelope = (number) =>
  JSON.stringify({
    schemaVersion: 1,
    updatedAt: '2026-12-29T12:00:00.000Z',
    data: { number },
  });

test('desktop saves in order, preserves the previous snapshot, and leaves no temporary files', async () => {
  const temporary = await mkdtemp(join(tmpdir(), 'darts-files-'));
  try {
    const files = stateFiles.createStateFiles(temporary);
    assert.equal(await files.load(), null);
    await Promise.all([files.save(envelope(1), null), files.save(envelope(2), envelope(1))]);
    assert.equal(await files.load(), envelope(2));
    assert.equal(await files.loadBackup(), envelope(1));
    assert.deepEqual((await readdir(temporary)).sort(), [
      'tournament-state.backup.json',
      'tournament-state.json',
    ]);
    assert.throws(() => files.save('{', envelope(2)), SyntaxError);
    assert.equal(await files.load(), envelope(2));
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});
