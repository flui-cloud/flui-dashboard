import { Dialog } from '@angular/cdk/dialog';
import { EnvironmentInjector, Injectable, afterNextRender, inject } from '@angular/core';
import type { InstancePageStore } from '../data/instance-page.store';
import { AddressKeysDialog } from './address-keys-dialog';
import { ChangeVersionsDialog } from './change-versions-dialog';
import { ExtendInstanceDialog } from './extend-instance-dialog';
import { RealDataDialog, RealDataTarget } from './real-data-dialog';
import { ReleaseInstanceDialog } from './release-instance-dialog';
import { RemoveInstanceDialog, Removing } from './remove-instance-dialog';

@Injectable()
export class InstanceDialogs {
  private readonly dialog = inject(Dialog);
  private readonly injector = inject(EnvironmentInjector);

  extend(store: InstancePageStore): void {
    this.dialog.open(ExtendInstanceDialog, options(store));
  }

  changeVersions(store: InstancePageStore): void {
    this.dialog.open(ChangeVersionsDialog, options(store));
  }

  realData(store: InstancePageStore): void {
    const target: RealDataTarget = {
      title: 'Replace its data with that of the original?',
      lost: `Everything written in the databases and volumes of ${store.instance()!.name} is lost.`,
      confirmLabel: 'Replace the data',
      permanent: false,
      plan: (choices) => store.planRealData(choices),
      take: (confirmed) => store.takeRealData(confirmed),
    };
    this.dialog.open(RealDataDialog, options(target));
  }

  release(store: InstancePageStore): void {
    this.dialog.open(ReleaseInstanceDialog, options(store));
  }

  addressKeys(store: InstancePageStore): void {
    this.dialog.open(AddressKeysDialog, options(store));
  }

  remove(store: InstancePageStore, lastBackup = false): void {
    const removing = this.dialog.open(RemoveInstanceDialog, {
      ...options<Removing>({ store, lastBackup }),
      role: 'alertdialog',
    });
    /** The button that opened it may be gone with what was said of the instance, and the keyboard with it. */
    removing.closed.subscribe(() => afterNextRender(focusTitle, { injector: this.injector }));
  }
}

function focusTitle(): void {
  const title = document.querySelector<HTMLElement>('h1');
  if (!title || document.activeElement !== document.body) return;
  title.tabIndex = -1;
  title.focus();
}

const options = <T>(data: T) => ({
  data,
  backdropClass: 'fl-backdrop',
  ariaModal: true,
  autoFocus: 'dialog' as const,
});
