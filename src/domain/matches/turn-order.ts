import { oppositeSide } from '../shared/side';
import type { BySide } from '../shared/side';
import type { LegRecord, MatchParticipant, TurnRecord } from './match';

type LegOpening = Pick<LegRecord, 'openingSide' | 'openingPlayerIndexBySide'>;

export function nextOpening(
  previous: LegOpening,
  participants: BySide<MatchParticipant>,
): LegOpening {
  return {
    openingSide: oppositeSide(previous.openingSide),
    openingPlayerIndexBySide: {
      A: (previous.openingPlayerIndexBySide.A + 1) % participants.A.playerIds.length,
      B: (previous.openingPlayerIndexBySide.B + 1) % participants.B.playerIds.length,
    },
  };
}

export function turnAt(
  opening: LegOpening,
  participants: BySide<MatchParticipant>,
  index: number,
): Pick<TurnRecord, 'side' | 'playerId'> {
  const side = index % 2 === 0 ? opening.openingSide : oppositeSide(opening.openingSide);
  const [first, second = first] = participants[side].playerIds;
  const playerIndex = opening.openingPlayerIndexBySide[side] + Math.floor(index / 2);
  return { side, playerId: playerIndex % 2 === 0 ? first : second };
}
