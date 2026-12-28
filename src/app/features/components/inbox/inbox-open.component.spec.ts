import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { InboxService } from '../../../core/api/api/inbox.service';
import { InboxStore } from '../../../core/services/inbox.store';
import { InboxOpenComponent } from './inbox-open.component';

describe('InboxOpenComponent', () => {
  const markRead = jasmine.createSpy('markRead').and.resolveTo();
  const one = jasmine.createSpy('one');

  const open = async (answer: Observable<unknown>) => {
    markRead.calls.reset();
    one.and.returnValue(answer);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: InboxService, useValue: { inboxControllerOne: one } },
        { provide: InboxStore, useValue: { markRead } },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ id: 'i1' })), snapshot: {} },
        },
      ],
    });
    const goTo = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    const page = TestBed.createComponent(InboxOpenComponent);
    await page.whenStable();
    page.detectChanges();
    return { goTo, text: (page.nativeElement as HTMLElement).textContent ?? '' };
  };
  const refused = (status: number) => throwError(() => new HttpErrorResponse({ status }));

  it('asks Flui now, marks it read and goes where it leads', async () => {
    const { goTo } = await open(of({ id: 'i1', link: '/agents/requests/r1' }));
    expect(one).toHaveBeenCalledWith('i1');
    expect(markRead).toHaveBeenCalledWith(['i1']);
    expect(goTo).toHaveBeenCalledWith('/agents/requests/r1', { replaceUrl: true });
  });

  it('says there is nothing for whoever is signed in now', async () => {
    const { goTo, text } = await open(refused(404));
    expect(text).toContain('Nothing here any more');
    expect(goTo).not.toHaveBeenCalled();
    expect(markRead).not.toHaveBeenCalled();
  });

  it('does not take silence for an answer', async () => {
    const { text } = await open(refused(0));
    expect(text).toContain('Flui did not answer');
  });
});
