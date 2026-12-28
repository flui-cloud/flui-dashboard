import {
  Directive,
  ElementRef,
  InjectionToken,
  NgZone,
  Signal,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { layAsCards, layAsTable } from './table-cards';

export type TableDensity = 'default' | 'dense' | 'log';

/** Whether tables are read downwards: the app says so while it is drawn for a phone. */
export const TABLES_AS_CARDS = new InjectionToken<Signal<boolean>>('tables as cards', {
  factory: () => signal(false),
});

@Directive({
  selector: 'table[flTable]',
  host: {
    class: 'fl-table',
    '[class.fl-table--dense]': 'density() === "dense"',
    '[class.fl-table--log]': 'density() === "log"',
  },
})
export class FlTable {
  private readonly table = inject<ElementRef<HTMLTableElement>>(ElementRef).nativeElement;
  private readonly zone = inject(NgZone);
  private readonly asCards = inject(TABLES_AS_CARDS);

  readonly density = input<TableDensity>('default');
  /** Compared across its columns, so it stays a grid on a phone and scrolls sideways. */
  readonly grid = input(false);

  constructor() {
    effect((onCleanup) => {
      if (!this.asCards() || this.grid() || this.density() === 'log') {
        layAsTable(this.table);
        return;
      }
      const changes = this.zone.runOutsideAngular(
        () => new MutationObserver(() => layAsCards(this.table)),
      );
      layAsCards(this.table);
      changes.observe(this.table, { childList: true, characterData: true, subtree: true });
      onCleanup(() => changes.disconnect());
    });
  }
}
