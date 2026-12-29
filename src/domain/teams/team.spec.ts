import { describe, expect, it } from 'vitest';
import { archiveTeam, createTeam, editTeam } from './team';

const players = ['p1', 'p2', 'p3'].map((id) => ({ id, name: id, createdAt: 'created' }));

describe('Team', () => {
  it('accepts empty and larger rosters and edits a team without changing its identity', () => {
    const created = createTeam('t1', '  Команда  ', [], 'created', players);
    if (!created.success) throw new Error(created.error);
    expect(created.value).toEqual({ id: 't1', name: 'Команда', createdAt: 'created', playerIds: [] });
    const changed = editTeam(created.value, ' Пара ', ['p3', 'p1', 'p2'], players);
    expect(changed).toEqual({
      success: true,
      value: { ...created.value, name: 'Пара', playerIds: ['p3', 'p1', 'p2'] },
    });
    expect(created.value.playerIds).toEqual([]);
  });

  it('rejects empty names, duplicate and unknown players, and edits to archived teams', () => {
    expect(createTeam('t1', ' ', [], 'created', players)).toEqual({
      success: false,
      error: 'EMPTY_NAME',
    });
    expect(createTeam('t1', 'Команда', ['p1', 'p1'], 'created', players)).toEqual({
      success: false,
      error: 'DUPLICATE_PLAYER',
    });
    expect(createTeam('t1', 'Команда', ['unknown'], 'created', players)).toEqual({
      success: false,
      error: 'PLAYER_NOT_FOUND',
    });
    const archived = archiveTeam(
      { id: 't1', name: 'Команда', playerIds: ['p1'], createdAt: 'created' },
      'archived',
    );
    expect(archiveTeam(archived, 'later').archivedAt).toBe('archived');
    expect(editTeam(archived, 'Команда', [], players)).toEqual({
      success: false,
      error: 'TEAM_ARCHIVED',
    });
  });
});
