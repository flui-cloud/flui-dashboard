/**
 * Asked twice with the same key, Flui gives back the instance of the first time.
 * So one request has one key however often it is sent, and any change has another.
 */
export class InstanceAttempt {
  private last: { asked: string; key: string } | null = null;

  keyFor(request: object): string {
    const asked = JSON.stringify(request);
    if (this.last?.asked !== asked) this.last = { asked, key: `dashboard:${randomText()}` };
    return this.last.key;
  }
}

/** `crypto.randomUUID` is only there over HTTPS. */
const randomText = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
