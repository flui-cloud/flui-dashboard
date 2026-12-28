import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConsoleNav } from '../../layout/console/console-nav';
import { otherPages } from '../../layout/console/phone-nav';
import { FlIcon } from '../../ui/primitives/icon';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';

/** Everything Flui does that has no place in the bar below. */
@Component({
  selector: 'app-pages-screen',
  imports: [RouterLink, FlIcon, PhoneBar],
  providers: [PHONE_ICONS],
  host: { class: 'fa-screen fa-screen--ground' },
  template: `
    <app-bar title="Everything" back="/account" />
    <label class="fa-search">
      <fl-icon name="lucideSearch" [size]="20" />
      <input
        #field
        type="search"
        aria-label="Search"
        placeholder="Search"
        (input)="words.set(field.value)"
        data-testid="search"
      />
    </label>
    <div class="fa-body fa-body--cards">
      @for (group of groups(); track group.label) {
        <section>
          <h2 class="fa-tiles__name">{{ group.label ?? 'Overview' }}</h2>
          <div class="fa-tiles">
            @for (item of group.items; track item.id) {
              <a
                class="fa-tile"
                [class.fa-tile--locked]="item.locked"
                [routerLink]="item.link"
                data-testid="tile"
              >
                <fl-icon [name]="item.locked ? 'lucideLock' : item.icon" [size]="24" />
                <span>{{ item.label }}</span>
                @if (item.attention) {
                  <span class="fa-tile__dot" role="img" aria-label="Needs a look"></span>
                }
              </a>
            }
          </div>
        </section>
      } @empty {
        <div class="fa-empty">
          <h2 class="fa-empty__title">Nothing called that</h2>
        </div>
      }
    </div>
  `,
})
export class PagesScreen {
  private readonly nav = inject(ConsoleNav);
  protected readonly words = signal('');
  protected readonly groups = computed(() => {
    const words = this.words().trim().toLowerCase();
    return otherPages(this.nav.sections())
      .map((s) => ({ ...s, items: s.items.filter((i) => i.label.toLowerCase().includes(words)) }))
      .filter((s) => s.items.length > 0);
  });
}
