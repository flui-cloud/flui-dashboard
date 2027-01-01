import { Clipboard } from '@angular/cdk/clipboard';
import { Component, inject, input, linkedSignal } from '@angular/core';
import { FlButton } from '../../../ui/primitives/button';

/** A text to put whole in the provider's console, with a button that copies it. */
@Component({
  selector: 'app-provider-guide-paste',
  imports: [FlButton],
  host: { class: 'flex w-full min-w-0 flex-col items-start gap-2' },
  template: `
    <pre class="paste fl-mono">{{ text() }}</pre>
    <button flButton size="sm" type="button" (click)="copy()">
      {{ copied() ? 'Copied' : label() }}
    </button>
  `,
  styles: `
    .paste {
      width: 100%;
      margin: 0;
      padding: 12px;
      border: 1px solid var(--fl-border);
      border-radius: var(--fl-radius-md);
      background: var(--fl-surface-subtle);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  `,
})
export class ProviderGuidePaste {
  private readonly clipboard = inject(Clipboard);

  readonly text = input.required<string>();
  readonly label = input('Copy');

  protected readonly copied = linkedSignal({ source: this.text, computation: () => false });

  protected copy(): void {
    this.copied.set(this.clipboard.copy(this.text()));
  }
}
