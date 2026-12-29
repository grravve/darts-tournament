import { describe, expect, it } from 'vitest';
import { archivePlayer, createPlayer, renamePlayer } from './player';

describe('Player', () => {
  it('normalizes names and keeps the original identity on rename', () => {
    const created = createPlayer('p1', '  Анна  ', 'created');
    if (!created.success) throw new Error(created.error);
    expect(created.value.name).toBe('Анна');
    expect(renamePlayer(created.value, ' Мария ')).toEqual({
      success: true,
      value: { id: 'p1', name: 'Мария', createdAt: 'created' },
    });
    expect(createPlayer('p2', '  ', 'created')).toEqual({ success: false, error: 'EMPTY_NAME' });
    expect(renamePlayer(created.value, '')).toEqual({ success: false, error: 'EMPTY_NAME' });
  });

  it('archives without changing the identity and keeps the first archival date', () => {
    const player = { id: 'p1', name: 'Анна', createdAt: 'created' };
    const archived = archivePlayer(player, 'archived');
    expect(archivePlayer(archived, 'later')).toEqual({ ...player, archivedAt: 'archived' });
    expect(renamePlayer(archived, 'Мария')).toEqual({ success: false, error: 'PLAYER_ARCHIVED' });
  });
});
