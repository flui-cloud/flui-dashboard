import { OverlayContainer } from '@angular/cdk/overlay';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { InstallPromptService } from '../../core/services/install-prompt.service';
import { LayoutService } from '../../core/services/layout.service';
import { AskFlui } from '../service/ask-flui.service';
import { IntroHelp } from './intro-help';

@Component({
  imports: [IntroHelp],
  template: `
    <ng-template #first><button data-testid="first">New Workspace</button></ng-template>
    <app-intro-help section="workspaces" [action]="first" />
  `,
})
class Page {}

@Component({ template: '' })
class Elsewhere {}

describe('the introduction opened from a page', () => {
  const phone = signal(false);
  const asked = signal(0);
  const install = signal(false);
  let overlay: HTMLElement;

  beforeEach(() => {
    phone.set(false);
    asked.set(0);
    install.set(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'elsewhere', component: Elsewhere }]),
        { provide: LayoutService, useValue: { phone } },
        { provide: InstallPromptService, useValue: { dialogOpen: install } },
        {
          provide: AskFlui,
          useValue: { ready: signal(true), unable: signal(false), busy: signal(false), asked },
        },
      ],
    });
    overlay = TestBed.inject(OverlayContainer).getContainerElement();
  });

  const panes = () => overlay.querySelectorAll('[data-testid="introduction"]').length;
  const settle = async () => {
    for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
  };
  const page = async (presses = 1) => {
    // Fetched here once, so that every test waits the same.
    await import('./intro-pane');
    const fixture = TestBed.createComponent(Page);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('[data-testid="what-is-this"]');
    for (let i = 0; i < presses; i++) button.click();
    return fixture;
  };

  it('is one, however many times the button is pressed', async () => {
    await page(3);
    await settle();
    expect(panes()).toBe(1);
    expect(overlay.querySelector('[data-testid="first"]')).toBeNull();
  });

  it('goes when the page takes its button away', async () => {
    const fixture = await page();
    await settle();
    expect(panes()).toBe(1);
    fixture.destroy();
    await settle();
    expect(panes()).toBe(0);
  });

  it('offers what the page offers when it covers it', async () => {
    phone.set(true);
    await page();
    await settle();
    expect(overlay.querySelector('[data-testid="first"]')).not.toBeNull();
  });

  it('does not open over the page that came next', async () => {
    (await page()).destroy();
    await settle();
    expect(panes()).toBe(0);
  });

  const leaving: Record<string, () => unknown> = {
    'its own button is pressed': () =>
      overlay.querySelector<HTMLElement>('[data-testid="intro-close"]')!.click(),
    'a question goes to the assistant': () => asked.set(1),
    'installing Flui is offered': () => install.set(true),
    'the page changes': () => TestBed.inject(Router).navigateByUrl('/elsewhere'),
  };
  for (const [what, act] of Object.entries(leaving)) {
    it(`closes when ${what}`, async () => {
      await page();
      await settle();
      expect(panes()).toBe(1);
      await act();
      await settle();
      expect(panes()).toBe(0);
    });
  }
});
