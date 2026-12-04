import { Component, input, output } from '@angular/core';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { SshTerminalComponent } from './ssh-terminal.component';

@Component({
  selector: 'app-instance-ssh-panel',
  imports: [FlPanel, FlButton, FlStatus, SshTerminalComponent],
  host: { class: 'fl-stack' },
  styles: `
    .instance-terminal {
      height: 500px;
    }
  `,
  template: `
    <fl-panel title="SSH terminal">
      <ng-container panelActions>
        <button
          [flButton]="terminalVisible() ? 'secondary' : 'primary'"
          size="sm"
          type="button"
          [disabled]="!canConnect()"
          (click)="toggleTerminal.emit()"
        >
          {{ terminalVisible() ? 'Disconnect' : 'Connect' }}
        </button>
      </ng-container>

      <div class="fl-stack">
        @if (!canConnect()) {
          <fl-status tone="neutral" [label]="unavailableReason()" />
        } @else if (terminalVisible()) {
          <fl-status tone="success" label="Connected" />
        } @else {
          <fl-status tone="neutral" label="Ready to connect" />
        }

        @if (terminalVisible() && canConnect()) {
          <div class="instance-terminal">
            <app-ssh-terminal
              [serverId]="serverId()"
              [serverIp]="serverIp()"
            />
          </div>
        }
      </div>
    </fl-panel>
  `,
})
export class InstanceSshPanel {
  readonly canConnect = input.required<boolean>();
  readonly unavailableReason = input('');
  readonly terminalVisible = input.required<boolean>();
  readonly serverId = input.required<string>();
  readonly serverIp = input.required<string>();
  readonly toggleTerminal = output<void>();
}
