import { Component, input, output } from '@angular/core';
import { WORKSPACE_ICONS } from './workspace-icons';

const KEYS = [
  { label: 'esc', name: 'Escape', send: '\x1b' },
  { label: 'tab', name: 'Tab', send: '\t' },
  { label: 'ctrl', name: 'Ctrl', send: '' },
  { label: '↑', name: 'Up', send: 'arrow-A' },
  { label: '↓', name: 'Down', send: 'arrow-B' },
  { label: '↵', name: 'Enter', send: '\r' },
  { label: '←', name: 'Left', send: 'arrow-D' },
  { label: '→', name: 'Right', send: 'arrow-C' },
  { label: '^C', name: 'Stop', send: '\x03' },
  { label: '/', name: 'Slash', send: '/' },
  { label: '-', name: 'Dash', send: '-' },
  { label: '|', name: 'Pipe', send: '|' },
  { label: '~', name: 'Tilde', send: '~' },
];

/** The keys a phone's keyboard lacks. Touching one leaves that keyboard as it was. */
@Component({
  selector: 'app-workspace-keys',
  providers: [WORKSPACE_ICONS],
  host: { class: 'fl-term__keys', role: 'toolbar', 'aria-label': 'Terminal keys' },
  template: `
    @for (key of keys; track key.name) {
      <button
        type="button"
        class="fl-term__key"
        [attr.aria-label]="key.name"
        [attr.aria-pressed]="key.send ? null : ctrl()"
        [disabled]="disabled()"
        (mousedown)="$event.preventDefault()"
        (click)="key.send ? this.key.emit(key.send) : ctrlFlip.emit()"
        [attr.data-testid]="'key-' + key.name.toLowerCase()"
      >
        {{ key.label }}
      </button>
    }
  `,
})
export class WorkspaceKeysComponent {
  readonly ctrl = input(false);
  readonly disabled = input(false);
  readonly key = output<string>();
  readonly ctrlFlip = output<void>();
  protected readonly keys = KEYS;
}
