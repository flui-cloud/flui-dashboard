/** Where a phone puts Flui on its home screen. An address and nothing else: whoever opens it signs in. */
export const phoneAddress = (): string => `${globalThis.location.origin}/get-app`;
