export const MARKS_PER_EGG = 3;
export const DEFAULT_EGG_LIMIT = 2;

// Legacy drafts may have ended partway through an egg.
export function draftEggLimit(marks: number): number {
  return Math.ceil(marks / MARKS_PER_EGG);
}
