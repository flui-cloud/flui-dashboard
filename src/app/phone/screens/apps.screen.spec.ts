import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { InboxStore } from '../../core/services/inbox.store';
import { AuthService } from '../../core/services/auth.service';
import { StackAccess } from '../../features/stacks/data/stack-access';
import { NowStore } from '../model/now.store';
import { AppsScreen } from './apps.screen';

describe('the apps of the phone, with none yet', () => {
  const draw = (mayImport: boolean): HTMLElement => {
    TestBed.configureTestingModule({
      imports: [AppsScreen],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: signal(null) } },
        { provide: InboxStore, useValue: { waiting: signal(0) } },
        {
          provide: NowStore,
          useValue: {
            follow: () => undefined,
            load: () => undefined,
            unread: signal(false),
            ready: signal(true),
            listed: signal([]),
            projects: signal([]),
          },
        },
        {
          provide: StackAccess,
          useValue: { mayCreate: signal(true), mayImport: signal(mayImport) },
        },
      ],
    });
    const fixture = TestBed.createComponent(AppsScreen);
    fixture.detectChanges();
    return fixture.nativeElement;
  };

  it('still leads to the import of a stack file', () => {
    const el = draw(true);
    expect(el.textContent).toContain('No apps yet');
    expect(el.querySelector('[data-testid="import-stack"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="new-stack"]')).toBeNull();
  });

  it('does not to whoever may not import one', () => {
    const el = draw(false);
    expect(el.querySelector('[data-testid="import-stack"]')).toBeNull();
    expect(el.querySelector('[aria-label="Stacks"]')).toBeNull();
  });
});
