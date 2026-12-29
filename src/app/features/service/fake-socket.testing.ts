/** The other side of a connection, in the tests of what speaks through one. */
export class FakeSocket {
  connected = false;
  readonly sent: [string, unknown][] = [];
  private readonly replies = new Map<string, (reply: unknown) => void>();
  private readonly heard = new Map<string, (...args: unknown[]) => void>();
  on(event: string, said: (...args: unknown[]) => void): void {
    this.heard.set(event, said);
  }
  emit(event: string, data: unknown, reply?: (reply: unknown) => void): void {
    this.sent.push([event, data]);
    if (reply) this.replies.set(event, reply);
  }
  /** What the server says of the last one it was sent under this name. */
  reply(event: string, reply: unknown): void {
    this.replies.get(event)?.(reply);
  }
  connect(): void {
    this.connected = true;
    this.hear('connect');
  }
  hear(event: string, ...args: unknown[]): void {
    this.heard.get(event)?.(...args);
  }
  fall(): void {
    this.connected = false;
    this.hear('disconnect', 'transport close');
  }
  asked(event: string): unknown[] {
    return this.sent.filter(([name]) => name === event).map(([, data]) => data);
  }
}
