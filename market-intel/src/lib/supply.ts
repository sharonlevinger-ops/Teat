/** How many coins there can be, for the "already in the market" share and the full value. Pure. */

/** Coins whose supply shrinks: the original maximum no longer says how many can still come. */
export const BURNED: ReadonlySet<string> = new Set(["binancecoin"]);

/** The fixed maximum when there is one; the coins that exist now when there is no cap or when coins are burned. */
export function fullSupply(id: string | null, max: number | null | undefined, total: number | null | undefined): number | null {
  return (id && BURNED.has(id) ? total : (max ?? total)) ?? null;
}
