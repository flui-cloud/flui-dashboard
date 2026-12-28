import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { FlField } from '../../../ui/patterns/field';
import { FlPanel } from '../../../ui/patterns/panel';
import type { InstancePlan } from '../data/copies.service';
import { ClosedBecause, InstanceAccessDraft, closedBecause } from '../data/instance-access.store';
import { NetworkDraft, networkDraftOf } from '../data/instance-network';
import type { StackDetail } from '../data/stacks.service';
import { ListedNetwork } from './listed-network';
import { NetworkEditor } from './network-editor';

const CLOSED_FOR: Record<ClosedBecause, string> = {
  data: 'Always closed with data of the original.',
  fork: 'Always closed: it runs code of another repository.',
  key: 'Always closed: it is given a key of the original.',
};

/** What a new instance can reach and who opens it, starting from what its stack says. */
@Component({
  selector: 'app-instance-access',
  imports: [FlField, FlPanel, ListedNetwork, NetworkEditor],
  template: `
    <fl-panel title="Network and sign-in">
      @if (locked(); as reason) {
        <fl-field label="It can reach" for="network-mode" [hint]="reason">
          <span class="fl-select-wrap">
            <select id="network-mode" class="fl-select" disabled data-testid="network-locked">
              <option>Nothing outside of it</option>
            </select>
          </span>
        </fl-field>
      } @else {
        <app-network-editor
          [draft]="access.network()"
          (draftChange)="choose($event)"
          [usual]="usual()"
          [means]="means()"
          [from]="listed()"
          [disabled]="disabled()"
        />
        @if (!access.network().mode) {
          <app-listed-network class="mt-3 block" [network]="plan().network" />
        }
        @if (mayOpen()) {
          <label class="fl-check mt-4 items-start">
            <input
              #box
              type="checkbox"
              [checked]="opens()"
              [disabled]="disabled()"
              (change)="open($any($event.target).checked)"
              data-testid="without-sign-in"
            />
            <span>Anybody who has an address can open it, without signing in</span>
          </label>
        }
      }
    </fl-panel>
  `,
})
export class InstanceAccess {
  protected readonly access = inject(InstanceAccessDraft);
  readonly plan = input.required<InstancePlan>();
  readonly defaults = input<StackDetail['instanceDefaults']>();
  readonly withData = input(false);
  readonly disabled = input(false);
  readonly changed = output<void>();

  protected readonly locked = computed(() => {
    const why = this.withData() ? 'data' : closedBecause(this.plan());
    return why && CLOSED_FOR[why];
  });
  protected readonly usual = computed(() =>
    this.defaults()?.network ? 'What this stack says' : 'As usual',
  );
  /** Of a list that is not whole yet the plan says nothing. */
  protected readonly means = computed(() =>
    this.access.unfinished() ? 'Write each address with its ports.' : this.plan().network.means,
  );
  protected readonly listed = computed(() => networkDraftOf(this.plan().network).addresses);
  protected readonly opens = computed(() => this.access.opens() ?? !this.plan().signIn);
  protected readonly mayOpen = computed(
    () => this.plan().limits.openAddresses === true || this.opens(),
  );

  protected choose(network: NetworkDraft): void {
    this.access.network.set(network);
    if (!this.access.unfinished()) this.changed.emit();
  }

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  private pressed = false;

  constructor() {
    /** Where nobody may open one, unticking takes the box itself away, and the keyboard with it. */
    afterRenderEffect(() => {
      if (this.box() || !this.pressed) return;
      this.pressed = false;
      if (document.activeElement !== document.body) return;
      this.element.nativeElement.querySelector<HTMLElement>('#network-mode')?.focus();
    });
  }

  protected open(opens: boolean): void {
    this.pressed = true;
    this.access.opens.set(opens);
    this.changed.emit();
  }
}
