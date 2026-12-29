export interface DesktopBridge {
  load(): Promise<string | null>;
  loadBackup(): Promise<string | null>;
  save(contents: string, previous: string | null): Promise<void>;
  exportData(contents: string): Promise<boolean>;
  toggleFullscreen(): Promise<void>;
}

declare global {
  interface Window {
    readonly dartsDesktop?: DesktopBridge;
  }
}
