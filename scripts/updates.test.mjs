import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import updates from '../electron/main/updates.cjs';

function setup(t, answers = [0, 0]) {
  const events = [];
  const window = Object.assign(new EventEmitter(), {
    isDestroyed: () => false,
    setProgressBar: () => {},
    setEnabled: (enabled) => events.push(enabled ? 'enabled' : 'disabled'),
  });
  t.after(() => window.emit('closed'));
  const updater = Object.assign(new EventEmitter(), {
    checkForUpdates: async () => ({ isUpdateAvailable: true, updateInfo: { version: '1.0.0' } }),
    downloadUpdate: async () => events.push('download'),
    quitAndInstall: () => events.push('install'),
  });
  const dialog = {
    showMessageBox: async () => {
      events.push('ask');
      return { response: answers.shift() };
    },
    showErrorBox: () => events.push('error'),
  };
  const files = { flush: async () => events.push('flush') };
  const check = updates.createUpdateCheck(window, dialog, updater, files);
  return { check, updater, events, files };
}

test('only one check at a time, two confirmations and a completed save before install', async (t) => {
  const { check, updater, events } = setup(t);
  assert.equal(updater.autoDownload, false);
  assert.equal(updater.autoInstallOnAppQuit, false);
  assert.equal(updater.allowPrerelease, false);
  assert.equal(updater.allowDowngrade, false);
  await Promise.all([check(), check()]);
  assert.deepEqual(events, ['ask', 'download', 'ask', 'disabled', 'flush', 'install']);
  updater.emit('error', new Error('Install failed'));
  assert.deepEqual(events.slice(-2), ['enabled', 'error']);
});

test('deferral at either prompt suppresses the same version until restart', async (t) => {
  for (const answers of [[1], [0, 1]]) {
    const { check, events } = setup(t, [...answers]);
    await check();
    await check();
    assert.deepEqual(events, answers.length === 1 ? ['ask'] : ['ask', 'download', 'ask']);
  }
});

test('offline and up-to-date checks stay silent', async (t) => {
  const { check, updater, events } = setup(t);
  updater.checkForUpdates = async () => {
    throw new Error('Offline');
  };
  await check();
  updater.checkForUpdates = async () => ({ isUpdateAvailable: false });
  await check();
  assert.deepEqual(events, []);
});

test('download and write failures prevent restarting', async (t) => {
  for (const stage of ['download', 'save']) {
    const { check, updater, files, events } = setup(t);
    const fail = async () => {
      throw new Error('Failure');
    };
    if (stage === 'download') updater.downloadUpdate = fail;
    else files.flush = fail;
    await check();
    assert.equal(events.includes('install'), false);
    assert.deepEqual(events.slice(-2), ['enabled', 'error']);
  }
});
