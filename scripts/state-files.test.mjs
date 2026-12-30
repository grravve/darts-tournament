import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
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

test('migration snapshot survives subsequent saves and flush waits for writes', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'darts-migration-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const files = stateFiles.createStateFiles(directory);
  const old = envelope(1);
  const current = JSON.stringify({ ...JSON.parse(old), schemaVersion: 2 });
  await files.save(old, null);
  await files.save(current, old);
  assert.throws(() => files.save(old, current), /downgrade/);
  const saving = files.save(current, current);
  await files.flush();
  assert.equal(await readFile(join(directory, 'tournament-state.before-v2.json'), 'utf8'), old);
  assert.equal(await files.loadBackup(), current);
  await saving;
});
