import { Injectable, signal } from '@angular/core';

export interface Handoff {
  readonly title: string;
  readonly text: string;
  /** The person already pressed the button that sends it. */
  readonly send?: boolean;
}

/**
 * What somebody chose to take from a page of Flui into a Workspace. It stays in
 * this page's memory: never in the address, never stored, gone at a reload.
 */
@Injectable({ providedIn: 'root' })
export class WorkspaceHandoffService {
  private readonly held = signal<Handoff | null>(null);
  readonly carried = this.held.asReadonly();

  carry(handoff: Handoff): void {
    this.held.set(handoff);
  }

  drop(): void {
    this.held.set(null);
  }
}
