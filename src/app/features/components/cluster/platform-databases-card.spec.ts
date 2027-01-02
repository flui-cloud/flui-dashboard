import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import {
  PlatformDatabasesService,
  PlatformDatabasesView,
} from '../../service/platform-databases.service';
import { PlatformDatabasesCard } from './platform-databases-card';

const view = (over: Partial<PlatformDatabasesView> = {}): PlatformDatabasesView => ({
  place: 'shared',
  says: '',
  canMove: true,
  whyNot: null,
  move: null,
  earlierCopies: false,
  lastBackupAt: '2027-01-01T03:00:00Z',
  ...over,
});
const going = (state: 'checking' | 'moving') =>
  view({
    canMove: false,
    whyNot: 'They are moving now.',
    move: { state, says: '', startedAt: '2027-01-02T03:00:00Z', changedAt: null },
  });
const moved = view({
  place: 'server',
  canMove: false,
  earlierCopies: true,
  move: { state: 'moved', says: '', startedAt: '2027-01-02T03:00:00Z', changedAt: null },
});

describe('PlatformDatabasesCard', () => {
  let fixture: ComponentFixture<PlatformDatabasesCard>;
  const api = {
    get: jasmine.createSpy(),
    move: jasmine.createSpy(),
    dropEarlierCopies: jasmine.createSpy(),
  };
  const confirm = jasmine.createSpy();

  function render(...answers: Observable<PlatformDatabasesView>[]): HTMLElement {
    api.get = jasmine.createSpy('get').and.returnValues(...answers);
    api.move = jasmine.createSpy('move').and.returnValue(of(going('checking')));
    api.dropEarlierCopies = jasmine
      .createSpy('drop')
      .and.returnValue(of({ ...moved, earlierCopies: false }));
    confirm.and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [PlatformDatabasesCard],
      providers: [
        { provide: PlatformDatabasesService, useValue: api },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: MaskModeService, useValue: { enabled: () => false } },
      ],
    });
    fixture = TestBed.createComponent(PlatformDatabasesCard);
    settle();
    return fixture.nativeElement;
  }
  const settle = (): void => {
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
  };
  const click = (id: string): void => {
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`).click();
    settle();
  };

  it('stays away from who may not see it', fakeAsync(() => {
    const el = render(throwError(() => new Error('403')));
    expect(el.textContent?.trim()).toBe('');
  }));

  it('follows a move through the minutes Flui does not answer', fakeAsync(() => {
    const el = render(
      of(view()),
      throwError(() => new Error('off')),
      of(going('moving')),
      of(moved),
    );
    click('platform-databases-move');
    expect(el.textContent).toContain('comes back by itself');
    for (let i = 0; i < 3; i++) {
      tick(3_000);
      settle();
    }
    expect(el.textContent).toContain('On the server');
    expect(api.get).toHaveBeenCalledTimes(4);
  }));

  it('does nothing when the person says no', fakeAsync(() => {
    render(of(view()));
    confirm.and.resolveTo(false);
    click('platform-databases-move');
    expect(api.move).not.toHaveBeenCalled();
  }));

  it('says why a move went back, and lets it be tried again', fakeAsync(() => {
    const el = render(
      of(
        view({
          move: {
            state: 'back',
            says: 'Nothing changed: the copy was not identical.',
            startedAt: null,
            changedAt: null,
          },
        }),
      ),
    );
    expect(el.textContent).toContain('the copy was not identical');
    expect(
      el.querySelector<HTMLButtonElement>('[data-testid="platform-databases-move"]')?.disabled,
    ).toBeFalse();
  }));

  it('deletes the files from before the move only when asked', fakeAsync(() => {
    const el = render(of(moved));
    click('platform-databases-drop');
    expect(api.dropEarlierCopies).toHaveBeenCalled();
    expect(el.querySelector('[data-testid="platform-databases-drop"]')).toBeNull();
  }));

  it('warns when Flui has no backup of its own', fakeAsync(() => {
    const el = render(of(view({ lastBackupAt: null })));
    expect(el.textContent).toContain('Flui has no backup of its own');
  }));
});
