/** The rest of it, with what nobody here knows of. */
export function without<T extends object, K extends keyof T>(
  from: T,
  keys: readonly K[],
): Omit<T, K> {
  const rest: Partial<T> = { ...from };
  for (const key of keys) delete rest[key];
  return rest as Omit<T, K>;
}
