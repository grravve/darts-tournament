export interface Game21Config {
  readonly mode: '21';
  readonly penaltyLimit: number;
}

export type GameConfig = Game21Config | { readonly mode: '501' } | { readonly mode: 'cricket' };
