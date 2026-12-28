import { Clipboard } from '@angular/cdk/clipboard';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ToastService } from '../../../shared/services/toast.service';
import type { AddressKey } from '../data/copies.service';
import { answered } from '../testing/copy-fixture';
import { AddressKeysDialog } from './address-keys-dialog';

const KEY: AddressKey = {
  component: 'web',
  url: 'https://try.example.com',
  cookie: 'flui_instance=abc123',
  until: '2026-12-28T18:00:00Z',
  reason: null,
};

describe('the keys of the addresses of an instance', () => {
  let fixture: ComponentFixture<AddressKeysDialog>;
  let copy: jasmine.Spy;
  let addressKeys: jasmine.Spy;
  const masked = signal(false);
  const asleep = signal(false);
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent ?? '';
  const press = (label: string) =>
    Array.from(element().querySelectorAll('button'))
      .find((b) => b.textContent!.includes(label))!
      .click();
  const held = () => (fixture.componentInstance as unknown as { keys(): unknown }).keys();

  async function render(): Promise<void> {
    copy = jasmine.createSpy('copy').and.returnValue(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: DIALOG_DATA, useValue: { addressKeys, asleep } },
        { provide: DialogRef, useValue: { close: () => undefined } },
        { provide: Clipboard, useValue: { copy } },
        { provide: MaskModeService, useValue: { enabled: masked } },
        {
          provide: ToastService,
          useValue: { showSuccess: () => undefined, showError: () => undefined },
        },
      ],
    });
    fixture = TestBed.createComponent(AddressKeysDialog);
    fixture.detectChanges();
    await answered(fixture);
  }

  beforeEach(() => {
    masked.set(false);
    asleep.set(false);
    addressKeys = jasmine
      .createSpy('addressKeys')
      .and.resolveTo([
        KEY,
        { ...KEY, component: 'api', cookie: null, until: null, reason: 'You may not open it.' },
      ]);
  });

  it('says that no script wakes one that sleeps', async () => {
    await render();
    expect(text()).not.toContain('does not wake it');
    TestBed.resetTestingModule();
    asleep.set(true);
    await render();
    expect(text()).toContain('A script with this key does not wake it.');
  });

  it('copies a key without writing it, and says why there is none', async () => {
    await render();
    expect(text()).not.toContain('abc123');
    expect(text()).toContain('Works until');
    expect(text()).toContain('You may not open it.');
    press('Copy the cookie');
    expect(copy).toHaveBeenCalledWith(KEY.cookie);
    press('Copy a curl');
    expect(copy).toHaveBeenCalledWith(
      `curl -H 'Cookie: flui_instance=abc123' 'https://try.example.com'`,
    );
  });

  it('is forgotten when the dialog closes, one still on its way too', async () => {
    await render();
    expect(held()).not.toBeNull();
    fixture.destroy();
    expect(held()).toBeNull();
    TestBed.resetTestingModule();
    let answer!: (keys: AddressKey[]) => void;
    addressKeys.and.returnValue(new Promise((done) => (answer = done)));
    await render();
    fixture.destroy();
    answer([KEY]);
    await new Promise((done) => setTimeout(done));
    expect(held()).toBeNull();
  });

  it('is not asked for on a shared screen, and is forgotten once it is shared', async () => {
    masked.set(true);
    await render();
    expect(addressKeys).not.toHaveBeenCalled();
    expect(text()).toContain('Mask mode is on');
    masked.set(false);
    await answered(fixture);
    expect(held()).not.toBeNull();
    masked.set(true);
    await answered(fixture);
    expect(held()).toBeNull();
    expect(text()).not.toContain('Copy the cookie');
  });

  it('says what the API answered when there is none for this session', async () => {
    addressKeys.and.rejectWith(
      new HttpErrorResponse({ status: 403, error: { message: 'A guest cannot have a key.' } }),
    );
    await render();
    expect(text()).toContain('A guest cannot have a key.');
  });
});
