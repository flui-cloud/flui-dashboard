import { Component, input, output } from '@angular/core';
import { AgentProposal, RequestAnswer } from '../../model/agent-cycle.models';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { AgentRequestCardComponent } from './agent-request-card.component';
import { AgentRequestOutcomeComponent } from './agent-request-outcome.component';

@Component({
  selector: 'app-agent-requests-panel',
  imports: [
    FlPanel,
    FlAlert,
    FlEmptyState,
    FlLoadingState,
    AgentRequestCardComponent,
    AgentRequestOutcomeComponent,
  ],
  host: { class: 'fl-stack' },
  template: `
    <fl-panel title="Waiting on you" [flush]="true">
      <span panelActions class="text-fl-caption text-fl-ink-muted" data-testid="waiting-count">
        {{ note() }}
      </span>

      @if (decideError(); as e) {
        <div class="border-b border-fl-border-subtle p-4">
          <fl-alert tone="error" title="Answer not sent" data-testid="decide-error">{{
            e
          }}</fl-alert>
        </div>
      }

      @if (loading()) {
        <fl-loading-state [rows]="2" data-testid="waiting-loading" />
      } @else {
        @if (answered(); as followed) {
          <app-agent-request-outcome
            class="border-b border-fl-border-subtle"
            data-testid="already-answered"
            [proposal]="followed"
            [busy]="deciding() === followed.id"
            (check)="check.emit($event)"
            (settle)="settle.emit($event)"
          />
        }
        @for (proposal of waiting(); track proposal.id) {
          <app-agent-request-card
            class="border-b border-fl-border-subtle last:border-b-0"
            [proposal]="proposal"
            [agentName]="nameOf(proposal.keyId)"
            [busy]="deciding() === proposal.id"
            [held]="held()"
            (decide)="decide.emit($event)"
          />
        } @empty {
          <fl-empty-state
            [compact]="true"
            title="Nothing is waiting on you"
            body="An agent that meets something it may not do on its own raises it here and carries on with the rest."
            data-testid="no-requests"
          />
        }
      }
    </fl-panel>

    @if (recent().length) {
      <fl-panel title="Recently answered" [flush]="true" data-testid="group-recent">
        @for (proposal of recent(); track proposal.id) {
          <app-agent-request-outcome
            class="border-b border-fl-border-subtle last:border-b-0"
            [proposal]="proposal"
            [busy]="deciding() === proposal.id"
            (check)="check.emit($event)"
            (settle)="settle.emit($event)"
          />
        }
      </fl-panel>
    }
  `,
})
export class AgentRequestsPanel {
  readonly waiting = input<AgentProposal[]>([]);
  readonly loading = input(false);
  readonly answered = input<AgentProposal | null>(null);
  readonly recent = input<AgentProposal[]>([]);
  readonly note = input('');
  readonly deciding = input<string | null>(null);
  readonly held = input(false);
  readonly decideError = input<string | null>(null);
  readonly keyNames = input<Record<string, string>>({});

  readonly decide = output<RequestAnswer>();
  readonly check = output<string>();
  readonly settle = output<{ id: string; happened: boolean }>();

  protected nameOf(keyId: string | null | undefined): string | null {
    if (!keyId) return null;
    return this.keyNames()[keyId] ?? null;
  }
}
