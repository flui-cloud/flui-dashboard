import { Component, input } from '@angular/core';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive } from '@angular/router';

export interface TabLink {
  readonly label: string;
  readonly link: string | readonly unknown[];
  readonly exact?: boolean;
  readonly query?: Record<string, string>;
}

const PART: IsActiveMatchOptions = {
  paths: 'subset',
  queryParams: 'ignored',
  matrixParams: 'ignored',
  fragment: 'ignored',
};

@Component({
  selector: 'fl-tabs',
  imports: [RouterLink, RouterLinkActive],
  host: { class: 'fl-tabs', role: 'navigation', '[attr.aria-label]': 'label()' },
  template: `
    @for (tab of tabs(); track tab.label) {
      <a
        class="fl-tab"
        [routerLink]="tab.link"
        [queryParams]="tab.query"
        routerLinkActive
        ariaCurrentWhenActive="page"
        [routerLinkActiveOptions]="tab.exact ? wholePath : partOfPath"
        >{{ tab.label }}</a
      >
    }
  `,
})
export class FlTabs {
  readonly tabs = input.required<readonly TabLink[]>();
  readonly label = input('Sections');
  protected readonly partOfPath = PART;
  protected readonly wholePath: IsActiveMatchOptions = { ...PART, paths: 'exact' };
}
