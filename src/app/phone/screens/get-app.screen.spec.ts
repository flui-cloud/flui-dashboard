import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AppInstallService } from '../../core/services/app-install.service';
import { LayoutService } from '../../core/services/layout.service';
import { GetAppScreen } from './get-app.screen';

describe('the page that puts Flui on a home screen', () => {
  const canAsk = signal(false);
  const byHand = signal(false);
  const installed = signal(false);
  const ask = jasmine.createSpy('ask');

  const open = (openedAsApp = false) => {
    TestBed.configureTestingModule({
      imports: [GetAppScreen],
      providers: [
        provideRouter([]),
        { provide: LayoutService, useValue: { inHand: signal(true) } },
        {
          provide: AppInstallService,
          useValue: { canAsk, byHand, installed, openedAsApp, ask },
        },
      ],
    });
    const go = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    const fixture = TestBed.createComponent(GetAppScreen);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    return { fixture, page, go };
  };

  beforeEach(() => {
    canAsk.set(false);
    byHand.set(false);
    installed.set(false);
    ask.calls.reset();
  });

  it('has one button where the browser can ask', () => {
    canAsk.set(true);
    const { page } = open();
    page.querySelector<HTMLButtonElement>('[data-testid="install"]')!.click();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(page.querySelector('[data-testid="steps"]')).toBeNull();
  });

  it('shows the two taps of an iPhone, and those of another browser', () => {
    byHand.set(true);
    const { fixture, page } = open();
    expect(page.textContent).toContain('Add to Home Screen');
    byHand.set(false);
    fixture.detectChanges();
    expect(page.textContent).toContain('Install app');
  });

  it('says so once it is there', () => {
    installed.set(true);
    const { page, go } = open();
    expect(page.textContent).toContain('Flui is on your phone');
    expect(go).not.toHaveBeenCalled();
  });

  it('is left at once inside the app itself', () => {
    installed.set(true);
    expect(open(true).go).toHaveBeenCalledOnceWith('/');
  });
});
