import { Component, computed, input, output, signal } from '@angular/core';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { GuideCommand, foundIn } from './connection-guide';
import { ProviderGuidePaste } from './provider-guide-paste';

/** One command in place of every step: what it prints is pasted back whole. */
@Component({
  selector: 'app-provider-guide-command',
  imports: [FlButton, FlStatus, ProviderGuidePaste],
  host: { class: 'flex flex-col gap-6 text-fl-body-sm' },
  template: `
    @if (command().open; as link) {
      <div class="flex flex-col items-start gap-2">
        <p>Open the terminal {{ providerName() }} offers in the browser.</p>
        <a flButton [href]="link.url" target="_blank" rel="noopener">{{ link.label }}</a>
      </div>
    }
    <div class="flex flex-col items-start gap-2">
      <p>Paste this command there. {{ command().does }}</p>
      <app-provider-guide-paste
        label="Copy the command"
        data-testid="guide-command"
        [text]="command().run"
      />
    </div>
    <div class="flex flex-col items-start gap-2">
      <label for="guide-printed">Paste here everything it printed. Flui fills in the rest.</label>
      <textarea
        id="guide-printed"
        class="fl-textarea fl-mono printed w-full"
        rows="5"
        autocomplete="off"
        spellcheck="false"
        [disabled]="disabled()"
        [attr.placeholder]="disabled() ? placeholder() : null"
        [value]="printed()"
        (input)="read($event)"
      ></textarea>
      @if (printed()) {
        <fl-status
          [tone]="missing() === 0 ? 'success' : 'warning'"
          [label]="total() - missing() + ' of ' + total() + ' values found'"
        />
      }
    </div>
  `,
  styles: `
    .printed {
      -webkit-text-security: disc;
    }
  `,
})
export class ProviderGuideCommand {
  readonly command = input.required<GuideCommand>();
  readonly providerName = input.required<string>();
  readonly disabled = input(false);
  readonly placeholder = input('');
  readonly found = output<Record<string, string>>();

  protected readonly printed = signal('');
  protected readonly total = computed(() => Object.keys(this.command().finds).length);
  protected readonly missing = computed(
    () => this.total() - Object.keys(foundIn(this.printed(), this.command())).length,
  );

  protected read(event: Event): void {
    this.printed.set((event.target as HTMLTextAreaElement).value);
    this.found.emit(foundIn(this.printed(), this.command()));
  }
}
