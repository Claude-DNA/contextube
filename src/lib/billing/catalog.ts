/** Prices in USD and the Context Tokens they grant. ConteXtube charges from this table; Studio only displays it. */
export const plans = {
  free: [0, 500],
  creator: [9, 6000],
  professional: [29, 20000],
  team: [79, 60000],
} as const;
export const packs = {
  5: 5000,
  10: 10000,
  25: 26250,
  50: 55000,
  100: 115000,
} as const;
export type Plan = keyof typeof plans;
/** Welcome grant for a new verified account. */
export const welcome = 1000;
/** Largest single reservation a Studio service may ask for. */
export const maxHold = 1000;
