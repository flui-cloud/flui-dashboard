/** `name:tag@sha256:...` names one exact image; the part before `@` is the name people chose. */
export function withoutDigest(imageRef: string): string {
  return imageRef.split('@')[0];
}

export function digestIn(imageRef: string | null | undefined): string | null {
  return imageRef?.split('@')[1] ?? null;
}

export function shortImageId(digest: string): string {
  return digest.replace(/^sha256:/, '').slice(0, 12);
}

export function shortCommit(commitSha: string): string {
  return commitSha.slice(0, 7);
}
