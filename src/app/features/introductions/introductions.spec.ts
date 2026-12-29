import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Dialog } from '@angular/cdk/dialog';
import { provideRouter } from '@angular/router';
import { LayoutService } from '../../core/services/layout.service';
import { AskFlui } from '../service/ask-flui.service';
import { INTRO_ICON_NAMES } from './intro-icons';
import { IntroHelp } from './intro-help';
import { IntroStage } from './intro-stage';
import { INTRO_PANELS, INTRO_SCENES } from './intro-scenes';
import { INTRODUCTIONS } from './introductions';
import { IntroSection } from './introduction.model';

const SECTIONS = Object.keys(INTRODUCTIONS) as IntroSection[];

describe('what each introduction is made of', () => {
  it('has a picture and a place for the panel at every step, wide and narrow', () => {
    for (const section of SECTIONS) {
      expect(INTRODUCTIONS[section].section).toBe(section);
      for (const step of [0, 1, 2]) {
        for (const wide of [true, false]) {
          const shapes = INTRO_SCENES[section](step, wide);
          expect(shapes.length).withContext(`${section} ${step}`).toBeGreaterThan(0);
          expect(new Set(shapes.map((s) => s.id)).size)
            .withContext(`${section} ${step} names`)
            .toBe(shapes.length);
          const place = INTRO_PANELS[section][wide ? 'wide' : 'narrow'][step];
          expect(place.left + place.width).toBeLessThanOrEqual(wide ? 1056 : 393);
        }
      }
    }
  });

  it('draws only icons that are there', () => {
    const used = JSON.stringify(INTRODUCTIONS).match(/lucide\w+/g) ?? [];
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((name) => !INTRO_ICON_NAMES.includes(name))).toEqual([]);
  });
});

@Component({
  imports: [IntroStage],
  template: `
    <ng-template #first><button data-testid="first">New Workspace</button></ng-template>
    <div [style.width.px]="width()">
      <app-intro-stage section="workspaces" [action]="first" [blocked]="blocked()" />
    </div>
  `,
})
class Host {
  readonly width = signal(1100);
  readonly blocked = signal<string | null>(null);
}

describe('an introduction on the page', () => {
  const flui = {
    ready: signal(true),
    unable: signal(false),
    busy: signal(false),
    asked: signal(0),
    ask: jasmine.createSpy('ask'),
  };
  let fixture: ComponentFixture<Host>;
  const all = (id: string) => {
    const page: HTMLElement = fixture.nativeElement;
    return [...page.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
  };
  const seen = async () => {
    await fixture.whenStable();
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    flui.ready.set(true);
    flui.unable.set(false);
    flui.ask.calls.reset();
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideRouter([]), { provide: AskFlui, useValue: flui }],
    });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await seen();
  });

  it('shows the three steps beside the picture, one open, and the way to begin', async () => {
    const steps = all('intro-step');
    expect(steps.map((s) => s.getAttribute('aria-expanded'))).toEqual(['true', 'false', 'false']);
    expect(all('first').length).toBe(1);
    steps[2].click();
    await seen();
    expect(all('intro-step')[2].textContent).toContain('keeps your files');
    expect(all('introduction')[0].classList).not.toContain('is-turning');
  });

  it('tells one step at a time where it is narrow', async () => {
    fixture.componentInstance.width.set(420);
    await seen();
    await seen();
    expect(all('intro-step')[0].getAttribute('aria-label')).toBe('Step 1: Create the environment');
    expect(all('intro-step')[0].getAttribute('aria-current')).toBe('step');
    expect(all('first').length).toBe(1);
  });

  it('says why in place of the button when nothing can be made', async () => {
    fixture.componentInstance.blocked.set('Workspaces are turned off on this installation.');
    await seen();
    expect(all('first').length).toBe(0);
    expect(all('unavailable')[0].textContent).toContain('turned off');
  });

  it('asks the assistant, and offers the guide where no model is connected', async () => {
    all('intro-question')[0].click();
    expect(flui.ask).toHaveBeenCalledOnceWith(INTRODUCTIONS.workspaces.questions[0]);
    flui.ready.set(false);
    await seen();
    expect(all('intro-question').length).toBe(0);
    expect(all('intro-guide').length).toBe(0);
    flui.unable.set(true);
    await seen();
    expect(all('intro-guide')[0].getAttribute('href')).toBe(INTRODUCTIONS.workspaces.guide);
  });

  it('stands still when asked to', async () => {
    const pause = all('intro-pause')[0];
    const still = pause.textContent?.includes('Play');
    pause.click();
    await seen();
    expect(all('introduction')[0].classList.contains('is-paused')).toBe(!still);
  });
});

describe('"What is this?"', () => {
  it('opens beside the page on a computer, and over the whole screen on a phone', async () => {
    const phone = signal(false);
    const dialog = { open: jasmine.createSpy('open') };
    TestBed.configureTestingModule({
      providers: [
        { provide: LayoutService, useValue: { phone } },
        { provide: Dialog, useValue: dialog },
      ],
    });
    const fixture = TestBed.createComponent(IntroHelp);
    fixture.componentRef.setInput('section', 'clusters');
    for (const whole of [false, true]) {
      phone.set(whole);
      fixture.detectChanges();
      fixture.nativeElement.querySelector('[data-testid="what-is-this"]').click();
      await import('./intro-pane');
      await fixture.whenStable();
      expect(dialog.open.calls.mostRecent().args[1].data).toEqual({
        section: 'clusters',
        action: null,
        whole,
      });
    }
  });
});
