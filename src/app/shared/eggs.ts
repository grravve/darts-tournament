import { MARKS_PER_EGG } from '../../domain/games/game21/eggs';

export function eggCount(marks: number): string {
  const full = Math.floor(marks / MARKS_PER_EGG);
  const partial = ['', 'черта', 'крест'][marks % MARKS_PER_EGG];
  return partial ? (full ? full + ' + ' + partial : partial) : String(full);
}

export function penaltyMarks(count: number): number[] {
  return Array.from({ length: Math.ceil(count / MARKS_PER_EGG) }, (_, index) =>
    Math.min(MARKS_PER_EGG, count - index * MARKS_PER_EGG),
  );
}
