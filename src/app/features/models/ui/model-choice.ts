import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FlButton } from '../../../ui/primitives/button';
import type { Choice } from '../data/model-view';

const AT_FIRST = 8;

/** The models an application may use. An account can offer a hundred: the chosen ones stay in view, the rest is searched. */
@Component({
  selector: 'app-model-choice',
  imports: [FlButton],
  host: { class: 'flex flex-col gap-2', role: 'group', 'aria-label': 'Models it may use' },
  template: `
    @if (choices().length > atFirst) {
      <div class="fl-input fl-input--lg">
        <input
          #search
          type="search"
          aria-label="Search models"
          placeholder="Search models"
          (input)="words.set(search.value)"
          data-testid="search-models"
        />
      </div>
    }
    @for (choice of shown(); track choice.id) {
      <label class="fl-radiocard" [attr.data-testid]="'model-' + choice.id">
        <input
          type="checkbox"
          [checked]="chosen().includes(choice.id)"
          [disabled]="disabled()"
          (change)="pick.emit(choice.id)"
        />
        <span class="flex flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <span class="fl-radiocard__text">
            <span class="fl-radiocard__title break-all">{{ choice.name }}</span>
            <span class="fl-radiocard__desc">{{ choice.from }}</span>
          </span>
          <span class="text-fl-caption text-fl-ink-muted">{{ choice.goes }}</span>
        </span>
      </label>
    } @empty {
      <p class="text-fl-body-sm text-fl-ink-muted">No model is called that.</p>
    }
    @if (hidden()) {
      <div>
        <button flButton="ghost" size="sm" type="button" (click)="showAll()">
          Show {{ hidden() }} more
        </button>
      </div>
    }
  `,
})
export class ModelChoice {
  readonly choices = input.required<readonly Choice[]>();
  readonly chosen = input.required<readonly string[]>();
  readonly disabled = input(false);
  readonly pick = output<string>();

  /** One that is taken out stays where it is: a row that leaves takes the focus with it. */
  private readonly everChosen = linkedSignal<readonly string[], readonly string[]>({
    source: this.chosen,
    computation: (now, before) => [...new Set([...(before?.value ?? []), ...now])],
  });
  protected readonly atFirst = AT_FIRST;
  protected readonly words = signal('');
  protected readonly all = signal(false);
  private readonly found = computed(() => {
    const words = this.words().trim().toLowerCase();
    return this.choices().filter((c) => `${c.name} ${c.from}`.toLowerCase().includes(words));
  });
  protected readonly shown = computed(() => {
    const found = this.found();
    if (this.all() || found.length <= AT_FIRST) return found;
    return found.filter((c, i) => i < AT_FIRST || this.everChosen().includes(c.id));
  });
  protected readonly hidden = computed(() => this.found().length - this.shown().length);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected showAll(): void {
    const before = new Set(this.shown().map((c) => c.id));
    const first = this.found().findIndex((c) => !before.has(c.id));
    this.all.set(true);
    afterNextRender(
      () => {
        const boxes =
          this.host.nativeElement.querySelectorAll<HTMLInputElement>('input[type=checkbox]');
        boxes[first]?.focus();
      },
      { injector: this.injector },
    );
  }
}
