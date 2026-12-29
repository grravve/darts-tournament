export type Side = 'A' | 'B';
export type BySide<T> = Readonly<Record<Side, T>>;

export function oppositeSide(side: Side): Side {
  return side === 'A' ? 'B' : 'A';
}
