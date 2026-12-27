/** Order-independent key for a unit or token-id list. */
export function idKey(ids: readonly string[]): string {
  return [...ids].sort().join("|");
}
