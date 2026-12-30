const CHECK_INTERVAL = 6 * 60 * 60 * 1000;

function createUpdateCheck(window, dialog, updater, files) {
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = false;
  updater.allowPrerelease = false;
  updater.allowDowngrade = false;
  let checking = false;
  let installing = false;
  let deferredVersion;

  function failed() {
    if (window.isDestroyed()) return;
    installing = false;
    window.setEnabled(true);
    dialog.showErrorBox('Обновление', 'Не удалось обновить приложение. Попробуйте позже.');
  }

  updater.on('error', () => {
    // Network failures reject the check/download promise. Install errors only emit an event.
    if (installing) failed();
  });
  updater.on('download-progress', ({ percent }) => {
    if (!window.isDestroyed()) window.setProgressBar(percent / 100);
  });

  async function confirm(message, action, detail) {
    const { response } = await dialog.showMessageBox(window, {
      type: 'info',
      title: 'Обновление Darts Tournament',
      message,
      detail,
      buttons: [action, 'Позже'],
      defaultId: 1,
      cancelId: 1,
    });
    return response === 0 && !window.isDestroyed();
  }

  async function check() {
    if (checking || installing || window.isDestroyed()) return;
    checking = true;
    try {
      const result = await updater.checkForUpdates().catch(() => null);
      if (!result?.isUpdateAvailable || window.isDestroyed()) return;
      const version = result.updateInfo.version;
      if (version === deferredVersion) return;
      if (
        !(await confirm(
          `Доступна версия ${version}`,
          'Скачать',
          'Во время загрузки можно продолжать игру.',
        ))
      ) {
        deferredVersion = version;
        return;
      }
      await updater.downloadUpdate();
      if (window.isDestroyed()) return;
      window.setProgressBar(-1);
      if (
        !(await confirm(
          `Версия ${version} готова к установке`,
          'Установить и перезапустить',
          'Сохранённые матчи останутся на устройстве. Несохранённые изменения в формах будут потеряны.',
        ))
      ) {
        deferredVersion = version;
        return;
      }
      window.setEnabled(false);
      await files.flush();
      if (window.isDestroyed()) return;
      installing = true;
      updater.quitAndInstall(false, true);
    } catch {
      failed();
    } finally {
      if (!window.isDestroyed()) window.setProgressBar(-1);
      checking = false;
    }
  }

  const timer = setInterval(check, CHECK_INTERVAL);
  window.once('closed', () => clearInterval(timer));
  return check;
}

module.exports = { createUpdateCheck };
