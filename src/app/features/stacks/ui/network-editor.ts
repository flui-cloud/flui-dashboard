import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  model,
} from '@angular/core';
import { FlDetails } from '../../../ui/patterns/details';
import { FlField } from '../../../ui/patterns/field';
import { FlButton } from '../../../ui/primitives/button';
import {
  AddressText,
  MOST_ADDRESSES,
  NETWORKS,
  NOT_ON_NAMES,
  NO_ADDRESS,
  NetworkDraft,
  NetworkMode,
  addressProblem,
  portsProblem,
} from '../data/instance-network';

/** What an instance can reach, for one and for all those of a stack. */
@Component({
  selector: 'app-network-editor',
  imports: [FlDetails, FlButton, FlField],
  template: `
    <fl-field label="It can reach" for="network-mode" [hint]="hint()">
      <span class="fl-select-wrap">
        <select
          id="network-mode"
          class="fl-select"
          [disabled]="disabled()"
          (change)="choose($any($event.target).value)"
        >
          <option value="" [selected]="!draft().mode">{{ usual() }}</option>
          @for (option of options; track option.mode) {
            <option [value]="option.mode" [selected]="option.mode === draft().mode">
              {{ option.label }}
            </option>
          }
        </select>
      </span>
      @if (means(); as text) {
        <fl-details label="What this means" about="for the network" [items]="[text]" />
      }
    </fl-field>
    @if (draft().mode === 'listed') {
      <fieldset class="flex flex-col gap-3" data-testid="listed-addresses">
        <legend class="sr-only">Addresses it can reach</legend>
        @for (row of rows(); track $index; let i = $index) {
          <div class="grid items-start gap-3 sm:grid-cols-[1fr_1fr_auto]" data-testid="address">
            <fl-field label="Address" [for]="'address-' + i" [error]="row.wrongAddress">
              <span class="fl-input">
                <input
                  [id]="'address-' + i"
                  autocomplete="off"
                  spellcheck="false"
                  maxlength="50"
                  placeholder="198.51.100.7"
                  [value]="row.address"
                  [disabled]="disabled()"
                  (change)="write(i, { address: $any($event.target).value })"
                />
              </span>
            </fl-field>
            <fl-field label="Ports" [for]="'ports-' + i" [error]="row.wrongPorts">
              <span class="fl-input">
                <input
                  [id]="'ports-' + i"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="443, 53/UDP"
                  [value]="row.ports"
                  [disabled]="disabled()"
                  (change)="write(i, { ports: $any($event.target).value })"
                />
              </span>
            </fl-field>
            <button
              flButton="ghost"
              size="sm"
              type="button"
              class="justify-self-start sm:mt-6"
              [disabled]="disabled() || rows().length === 1"
              [attr.aria-label]="'Remove address ' + (i + 1)"
              (click)="remove(i)"
            >
              Remove
            </button>
          </div>
        }
        <div class="flex flex-wrap items-center gap-3">
          <button
            flButton
            size="sm"
            type="button"
            [disabled]="disabled() || rows().length >= most"
            (click)="add()"
            data-testid="add-address"
          >
            Add an address
          </button>
          <span class="text-fl-body-sm text-fl-ink-muted">{{ notOnNames }}</span>
        </div>
      </fieldset>
    }
  `,
  host: { class: 'flex flex-col gap-4' },
})
export class NetworkEditor {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly draft = model.required<NetworkDraft>();
  readonly usual = input('As usual');
  readonly hint = input<string>();
  /** What the API says of the choice, for who asks. */
  readonly means = input<string>();
  /** What the list starts from when it is chosen. */
  readonly from = input<readonly AddressText[]>([]);
  readonly disabled = input(false);

  protected readonly options = NETWORKS;
  protected readonly most = MOST_ADDRESSES;
  protected readonly notOnNames = NOT_ON_NAMES;
  protected readonly rows = computed(() =>
    this.draft().addresses.map((row) => ({
      ...row,
      wrongAddress: addressProblem(row),
      wrongPorts: portsProblem(row),
    })),
  );

  protected choose(mode: NetworkMode | ''): void {
    const { addresses } = this.draft();
    const known = addresses.length ? addresses : this.from();
    this.draft.set({ mode, addresses: known.length ? known : [NO_ADDRESS] });
  }

  protected write(at: number, said: Partial<AddressText>): void {
    this.change((all) => all.map((row, i) => (i === at ? { ...row, ...said } : row)));
  }

  protected add(): void {
    this.change((all) => [...all, NO_ADDRESS]);
    this.focusOn(`#address-${this.rows().length - 1}`);
  }

  protected remove(at: number): void {
    this.change((all) => all.filter((_, i) => i !== at));
    this.focusOn('[data-testid="add-address"]');
  }

  /** The button that was pressed goes with its row, or the new field is what comes next. */
  private focusOn(selector: string): void {
    afterNextRender(
      () => this.element.nativeElement.querySelector<HTMLElement>(selector)?.focus(),
      { injector: this.injector },
    );
  }

  private change(to: (all: readonly AddressText[]) => readonly AddressText[]): void {
    this.draft.update((draft) => ({ ...draft, addresses: to(draft.addresses) }));
  }
}
