import './desktop';

export async function exportData(contents: string): Promise<boolean> {
  if (window.dartsDesktop) return window.dartsDesktop.exportData(contents);
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'darts-tournament.json';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export async function toggleFullscreen(): Promise<void> {
  if (window.dartsDesktop) return window.dartsDesktop.toggleFullscreen();
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
}
