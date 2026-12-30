import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AskFlui } from '../../features/service/ask-flui.service';
import { IntroHelp } from '../../features/introductions/intro-help';
import { NowStore } from '../model/now.store';
import { StackAccess } from '../../features/stacks/data/stack-access';
import { PhoneBar } from '../ui/bar';
import { AppsScreen } from './apps.screen';

describe('the apps of the phone, when none is shown', () => {
  const nothingYet = signal(false);
  const picked = signal<{ id: string; name: string } | null>(null);
  const project = signal<string | null>(null);
  const mayImport = signal(true);

  beforeEach(() => {
    nothingYet.set(false);
    picked.set(null);
    project.set(null);
    mayImport.set(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: NowStore,
          useValue: {
            follow: () => undefined,
            load: async () => undefined,
            unread: signal(false),
            ready: signal(true),
            listed: signal([]),
            projects: signal([]),
            nothingYet,
            picked,
            project,
          },
        },
        { provide: StackAccess, useValue: { mayCreate: signal(true), mayImport } },
        {
          provide: AskFlui,
          useValue: {
            ready: signal(true),
            unable: signal(false),
            busy: signal(false),
            asked: signal(0),
          },
        },
      ],
    }).overrideComponent(AppsScreen, {
      remove: { imports: [PhoneBar, IntroHelp] },
      add: { schemas: [NO_ERRORS_SCHEMA] },
    });
  });

  const show = () => {
    const fixture = TestBed.createComponent(AppsScreen);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    return { host, find: (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`) };
  };

  it('introduces Applications when there is none anywhere', () => {
    nothingYet.set(true);
    const { find } = show();
    expect(find('introduction')).not.toBeNull();
    expect(find('deploy')).not.toBeNull();
  });

  it('names the project that has none, and can show the others', () => {
    picked.set({ id: 'p1', name: 'Web' });
    project.set('p1');
    const { host, find } = show();
    expect(find('introduction')).toBeNull();
    expect(host.textContent).toContain('No apps in Web');
    find('every-project')!.click();
    expect(project()).toBeNull();
  });

  it('claims nothing about what this person may not see', () => {
    const { host, find } = show();
    expect(find('introduction')).toBeNull();
    expect(host.textContent).toContain('No apps you can see');
  });

  it('still leads to the import of a stack file, to whoever may import one', () => {
    for (const nothing of [true, false]) {
      nothingYet.set(nothing);
      mayImport.set(true);
      const { find } = show();
      expect(find('import-stack')).not.toBeNull();
      expect(find('new-stack')).toBeNull();
      mayImport.set(false);
      expect(show().host.querySelector('[aria-label="Stacks"]')).toBeNull();
    }
  });
});
