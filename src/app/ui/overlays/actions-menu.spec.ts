import { Dialog, DialogModule } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlActionsMenu } from './actions-menu';

@Component({ template: '<button type="button">Inside</button>' })
class Inside {}

@Component({
  imports: [DialogModule, FlActionsMenu],
  template: `<fl-actions-menu [items]="[{ id: 'open', label: 'Open' }]" (action)="open()" />`,
})
class Page {
  private readonly dialog = inject(Dialog);
  open(): void {
    this.dialog.open(Inside);
  }
}

describe('a menu of actions', () => {
  it('has the focus again once the dialog it opened is closed', async () => {
    const fixture = TestBed.createComponent(Page);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const trigger = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    trigger.focus();
    trigger.click();
    fixture.detectChanges();
    const item = document.querySelector<HTMLElement>('.fl-menu__item')!;
    item.focus();
    item.click();
    await fixture.whenStable();
    expect(document.activeElement).not.toBe(trigger);
    TestBed.inject(Dialog).closeAll();
    await fixture.whenStable();
    expect(document.activeElement).toBe(trigger);
    fixture.nativeElement.remove();
  });
});
