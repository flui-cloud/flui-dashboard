/** The chosen regions among those of a provider, or all of them when none of its own was chosen. */
export function offeredRegions<T extends { id: string }>(
  all: readonly T[],
  chosen: readonly string[],
): T[] {
  const offered = all.filter((region) => chosen.includes(region.id));
  return offered.length > 0 ? offered : [...all];
}
