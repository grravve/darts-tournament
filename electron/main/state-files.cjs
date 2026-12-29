const { randomUUID } = require('node:crypto');
const { lstat, mkdir, readFile, rename, rm, writeFile } = require('node:fs/promises');
const { join } = require('node:path');

const MAX_BYTES = 20 * 1024 * 1024;

function assertEnvelope(contents) {
  if (typeof contents !== 'string' || Buffer.byteLength(contents) > MAX_BYTES) {
    throw new Error('Invalid state size');
  }
  const value = JSON.parse(contents);
  if (value?.schemaVersion !== 1 || typeof value.updatedAt !== 'string' || !value.data) {
    throw new Error('Invalid state envelope');
  }
}

async function writeAtomic(file, contents) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, contents, { flag: 'wx', mode: 0o600, flush: true });
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined);
  }
}

function createStateFiles(directory) {
  const primary = join(directory, 'tournament-state.json');
  const backup = join(directory, 'tournament-state.backup.json');
  let queue = Promise.resolve();

  async function load(file) {
    await queue;
    try {
      const info = await lstat(file);
      if (!info.isFile() || info.size > MAX_BYTES) throw new Error('Invalid state file');
      return await readFile(file, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  return {
    load: () => load(primary),
    loadBackup: () => load(backup),
    save(contents, previous) {
      assertEnvelope(contents);
      if (previous !== null) assertEnvelope(previous);
      const operation = queue.then(async () => {
        await mkdir(directory, { recursive: true });
        if (previous !== null) await writeAtomic(backup, previous);
        await writeAtomic(primary, contents);
      });
      queue = operation.catch(() => undefined);
      return operation;
    },
  };
}

module.exports = { assertEnvelope, createStateFiles, writeAtomic };
