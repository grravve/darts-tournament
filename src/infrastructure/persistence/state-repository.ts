import type { AppStateRepository } from '../../application/persistence/app-state-repository';
import type { DesktopBridge } from '../platform/desktop';

const STATE_KEY = 'darts.app-state';
const BACKUP_KEY = 'darts.app-state.backup';

export class BrowserStateRepository implements AppStateRepository {
  private observed: string | null = null;

  constructor(private readonly storage?: Pick<Storage, 'getItem' | 'setItem'>) {}

  async load(): Promise<string | null> {
    this.observed = (this.storage ?? globalThis.localStorage).getItem(STATE_KEY);
    return this.observed;
  }

  async loadBackup(): Promise<string | null> {
    return (this.storage ?? globalThis.localStorage).getItem(BACKUP_KEY);
  }

  async save(contents: string, previous: string | null, importing: boolean): Promise<void> {
    const write = () => {
      const storage = this.storage ?? globalThis.localStorage;
      if (storage.getItem(STATE_KEY) !== this.observed) throw new Error('Stored data changed');
      if (importing && previous !== null) storage.setItem(BACKUP_KEY, previous);
      storage.setItem(STATE_KEY, contents);
      this.observed = contents;
    };
    const locks = globalThis.navigator?.locks;
    if (locks) await locks.request(STATE_KEY, write);
    else write();
  }
}

export function createStateRepository(): AppStateRepository {
  const bridge: DesktopBridge | undefined = window.dartsDesktop;
  if (!bridge) return new BrowserStateRepository();
  return {
    load: () => bridge.load(),
    loadBackup: () => bridge.loadBackup(),
    save: (contents, previous) => bridge.save(contents, previous),
  };
}
