import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { FlField } from '../../../ui/patterns/field';
import { FlPanel } from '../../../ui/patterns/panel';
import type { InstancePlan } from '../data/copies.service';
import { ClosedBecause, InstanceAccessDraft, closedBecause } from '../data/instance-access.store';
import { NetworkDraft, OPEN_REACHES, networkDraftOf, networkLabel } from '../data/instance-network';
import type { StackDetail } from '../data/stacks.service';
import { ListedNetwork } from './listed-network';
import { NetworkEditor } from './network-editor';

const CLOSED_FOR: Record<ClosedBecause, string> = {
  data: 'Always closed with data of the original',
  fork: 'Always closed: it runs code of another repository',
  key: 'Always closed: it gets a key of the original',
};

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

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
          [hint]="hint()"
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
            <span>No sign-in to open it</span>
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
  /** What it is when nothing is chosen. With a choice made the plan tells of that, so the last one without is kept. */
  private readonly usually = linkedSignal<InstancePlan, InstancePlan['network'] | null>({
    source: this.plan,
    computation: ({ network }, before) =>
      this.access.network().mode ? (before?.value ?? null) : network,
  });
  protected readonly usual = computed(() => {
    const what = this.defaults()?.network ? 'What this stack says' : 'As usual';
    const network = this.usually();
    return network ? `${what}: ${lowerFirst(networkLabel(network))}` : what;
  });
  private readonly isOpen = computed(
    () => (this.access.network().mode || this.plan().network.mode) === 'open',
  );
  protected readonly hint = computed(() => {
    if (this.access.unfinished()) return 'Write each address with its ports';
    return this.isOpen() ? OPEN_REACHES : undefined;
  });
  protected readonly means = computed(() =>
    this.access.unfinished() || this.isOpen() ? undefined : this.plan().network.means,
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
