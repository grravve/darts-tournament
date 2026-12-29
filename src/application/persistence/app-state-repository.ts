export interface AppStateRepository {
  load(): Promise<string | null>;
  loadBackup(): Promise<string | null>;
  save(contents: string, previous: string | null, importing: boolean): Promise<void>;
}
