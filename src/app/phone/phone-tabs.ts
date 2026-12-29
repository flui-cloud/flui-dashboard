import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { InboxStore } from '../core/services/inbox.store';
import { SandboxService } from '../core/services/sandbox.service';
import { isAlarm } from '../features/model/inbox.models';
import { ConsoleNav } from '../layout/console/console-nav';
import { PhoneTab, monitorItems, phoneTabOf } from '../layout/console/phone-nav';
import { FlIcon } from '../ui/primitives/icon';
import { PHONE_ICONS } from './ui/icons';

interface Tab {
  readonly id: PhoneTab;
  readonly label: string;
  readonly icon: string;
  readonly link: string;
  readonly waiting: number;
}

@Component({
  selector: 'app-phone-tabs',
  imports: [RouterLink, FlIcon],
  providers: [PHONE_ICONS],
  host: { class: 'fa-tabs', role: 'navigation', 'aria-label': 'Main' },
  template: `
    @for (tab of tabs(); track tab.id) {
      <a
        class="fa-tab"
        [routerLink]="tab.link"
        [attr.aria-current]="tab.id === current() ? 'page' : null"
        [attr.aria-label]="
          tab.waiting ? tab.label + ', ' + tab.waiting + ' waiting for you' : tab.label
        "
        [attr.data-testid]="'tab-' + tab.id"
      >
        <fl-icon [name]="tab.icon" [size]="24" />
        {{ tab.label }}
        @if (tab.waiting) {
          <span class="fa-tab__count" aria-hidden="true">{{
            tab.waiting > 9 ? '9+' : tab.waiting
          }}</span>
        }
      </a>
    }
  `,
})
export class PhoneTabs {
  private readonly nav = inject(ConsoleNav);
  private readonly inbox = inject(InboxStore);
  private readonly sandbox = inject(SandboxService);
  private readonly router = inject(Router);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly current = computed(() => phoneTabOf(this.url(), this.nav.sections()));

  private readonly forYou = computed(
    () => this.inbox.waiting() + this.inbox.latest().filter(isAlarm).length,
  );

  protected readonly tabs = computed<Tab[]>(() => {
    const monitor = this.sandbox.guest() ? monitorItems(this.nav.sections())[0]?.link : '/monitor';
    const tab = (id: PhoneTab, label: string, icon: string, link: string, waiting = 0): Tab => ({
      id,
      label,
      icon,
      link,
      waiting,
    });
    return [
      tab('chat', 'Chat', 'lucideMessageCircle', '/assistant'),
      ...(monitor ? [tab('monitor', 'Monitor', 'lucideActivity', monitor)] : []),
      ...(this.sandbox.allows('GET', '/workspaces')
        ? [tab('agents', 'Workspaces', 'lucideSquareTerminal', '/workspaces')]
        : []),
      ...(this.inbox.available()
        ? [tab('approvals', 'Inbox', 'lucideInbox', '/inbox', this.forYou())]
        : []),
      tab('all', 'All', 'lucideLayoutGrid', '/more'),
    ];
  });
}
