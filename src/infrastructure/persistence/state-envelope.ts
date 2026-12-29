import type { AppState } from '../../application/persistence/app-state';

export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
export const SCHEMA_VERSION = 1;

export function encodeState(data: AppState, updatedAt: string): string {
  return JSON.stringify({ schemaVersion: SCHEMA_VERSION, updatedAt, data });
}
