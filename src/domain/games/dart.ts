import { err, ok } from '../shared/result';
import type { Result } from '../shared/result';

export type Dart =
  | { readonly kind: 'miss' }
  | { readonly kind: 'number'; readonly sector: number; readonly multiplier: 1 | 2 | 3 }
  | { readonly kind: 'bull'; readonly multiplier: 1 | 2 };

export function dartPoints(dart: Dart): number {
  switch (dart.kind) {
    case 'miss':
      return 0;
    case 'bull':
      if (dart.multiplier !== 1 && dart.multiplier !== 2) throw new RangeError('Invalid bull');
      return 25 * dart.multiplier;
    case 'number':
      if (!Number.isInteger(dart.sector) || dart.sector < 1 || dart.sector > 20) {
        throw new RangeError('Sector must be an integer from 1 to 20');
      }
      if (![1, 2, 3].includes(dart.multiplier)) throw new RangeError('Invalid multiplier');
      return dart.sector * dart.multiplier;
  }
}

export function readDartPoints(dart: Dart): Result<number, 'INVALID_DART'> {
  try {
    const points = dartPoints(dart);
    return Number.isInteger(points) ? ok(points) : err('INVALID_DART');
  } catch {
    return err('INVALID_DART');
  }
}
