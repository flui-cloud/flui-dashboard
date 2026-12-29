import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { Clone, CopiesService } from '../data/copies.service';
import { StackPageStore } from '../data/stack-page.store';
import {
  answered,
  testClone,
  testNoted,
  testRealData,
  testRealPlan,
} from '../testing/copy-fixture';
import { inView } from '../testing/in-view';
import { testStack } from '../testing/stack-fixture';
import { StackCloning } from './stack-cloning';

describe('a permanent copy on its way', () => {
  let fixture: ComponentFixture<StackCloning>;
  let copies: jasmine.SpyObj<CopiesService>;
  let done: jasmine.Spy;
  let gone: jasmine.Spy;
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent ?? '';

  async function render(answer: () => Promise<Clone>, may = true, mayCopy = may): Promise<void> {
    copies = jasmine.createSpyObj<CopiesService>('CopiesService', [
      'cloning',
      'retryClone',
      'abandonClone',
      'planCloneDataAgain',
      'copyCloneDataAgain',
    ]);
    copies.cloning.and.callFake(answer);
    TestBed.configureTestingModule({
      providers: [
        { provide: CopiesService, useValue: copies },
        { provide: StackPageStore, useValue: { stack: signal(testStack()) } },
        {
          provide: PermissionService,
          useValue: { can: (key: string) => (key === 'data:copy' ? mayCopy : may) },
        },
        { provide: ConfirmService, useValue: { confirm: async () => true } },
      ],
    });
    fixture = TestBed.createComponent(StackCloning);
    done = jasmine.createSpy('done');
    gone = jasmine.createSpy('gone');
    fixture.componentInstance.done.subscribe(done);
    fixture.componentInstance.gone.subscribe(gone);
    fixture.detectChanges();
    await answered(fixture);
  }

  it('says how far it is', async () => {
    await render(async () => testClone());
    expect(text()).toContain('Being made as a copy of Shop');
    expect(text()).toContain('40% · Waiting for: api');
  });

  it('leaves the figure out while only data is copied', async () => {
    await render(async () => testClone({ progress: 0, waitingFor: ['the data of "db"'] }));
    expect(text()).toContain('Waiting for: the data of "db"');
    expect(text()).not.toContain('0%');
  });

  it('repeats why it stopped, and goes on', async () => {
    const error = 'The image of "api" cannot be downloaded with your access.';
    await render(async () => testClone({ state: 'failed', error }));
    expect(text()).toContain(error);
    copies.retryClone.and.resolveTo(testClone());
    element().querySelector('button')!.click();
    await answered(fixture);
    expect(copies.retryClone).toHaveBeenCalledOnceWith({ id: 's1', projectId: 'p1' }, false);
  });

  describe('with data of the original', () => {
    const byId = (id: string) => element().querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const stopped = () =>
      testClone({
        state: 'failed',
        error: 'The check of "anonymize" failed.',
        realData: testRealData({ state: 'cleared', databases: [] }),
        copiesDataAgain: true,
      });

    it('says how far its data is and that nothing keeps it apart', async () => {
      await render(async () =>
        testClone({ realData: testRealData({ state: 'preparing', notAnonymized: true }) }),
      );
      const said = byId('copy-real-data')!.textContent;
      expect(said).toContain('The steps of flui.yaml run on it');
      expect(said).toContain('Once it runs, it can send email and take payments with this data.');
    });

    it('says what it can do with that data only while it is in it', async () => {
      for (const [state, said] of [
        ['ready', 'It can send email'],
        ['copying', 'Once it runs, it can send email'],
        ['clearing', null],
        ['cleared', null],
        ['gone', null],
      ] as const) {
        TestBed.resetTestingModule();
        await render(async () => testClone({ realData: testRealData({ state }) }));
        const acts = byId('acts-outside')?.textContent ?? null;
        if (said) expect(acts).withContext(state).toContain(said);
        else expect(acts).withContext(state).toBeNull();
      }
    });

    it('goes on only by copying the data again', async () => {
      await render(async () => stopped());
      expect(text()).not.toContain('Go on');
      copies.planCloneDataAgain.and.resolveTo(
        testRealPlan(testNoted(['data_replaced', 'Gone.'], ['shares_with_original', 'Together.'])),
      );
      copies.copyCloneDataAgain.and.resolveTo(testClone());
      byId('copy-data-again')!.click();
      await answered(fixture);
      const inDialog = <T extends HTMLElement>(selector: string) =>
        document.querySelector<T>(`.cdk-overlay-container ${selector}`)!;
      expect(inDialog('[data-testid="note-acts_outside"]')).not.toBeNull();
      expect(inView(inDialog('[data-testid="data-dangers"]'))).toContain(
        'Once it runs, it uses what the stack shares with the original',
      );
      expect(inDialog('label[for="real-data-confirm"]').textContent).toContain(
        'lose what is in this copy now',
      );
      const input = inDialog<HTMLInputElement>('#real-data-confirm');
      input.value = 'Shop';
      input.dispatchEvent(new Event('input'));
      await answered(fixture);
      inDialog('[data-testid="take-real-data"]').click();
      await answered(fixture);
      expect(copies.copyCloneDataAgain).toHaveBeenCalledOnceWith(
        { id: 's1', projectId: 'p1' },
        {
          confirm: 'Shop',
          databases: [
            { component: 'db', use: 'copy' },
            { component: 'cache', use: 'empty' },
          ],
        },
      );
      expect(copies.retryClone).not.toHaveBeenCalled();
      expect(text()).toContain('Being made as a copy of Shop');
    });

    for (const [told, reachesOriginal, said] of [
      ['said to reach the original', true, true],
      ['of an older Flui, which does not say it', undefined, true],
      ['said to be apart', false, false],
    ] as const) {
      it(`speaks of its network beside its data and before copying it again: ${told}`, async () => {
        const realData = testRealData({ state: 'preparing' });
        await render(async () => testClone({ realData, reachesOriginal }));
        expect(!!byId('not-separate')).toBe(said);
        TestBed.resetTestingModule();
        await render(async () => ({ ...stopped(), reachesOriginal }) as Clone);
        copies.planCloneDataAgain.and.resolveTo(testRealPlan());
        byId('copy-data-again')!.click();
        await answered(fixture);
        const before = document.querySelector(
          '.cdk-overlay-container [data-testid="data-dangers"]',
        )!;
        expect(inView(before)).toContain('It can send email');
        expect(inView(before).includes('reach each other')).toBe(said);
      });
    }

    it('says which role that takes to who has not got it', async () => {
      await render(async () => stopped(), true, false);
      expect(byId('copy-data-again')).toBeNull();
      expect(byId('clone-data-again')!.textContent).toContain('a role that allows copying data');
      expect(byId('give-up-clone')).not.toBeNull();
    });
  });

  it('offers nothing to somebody who may only look', async () => {
    await render(async () => testClone({ state: 'failed', error: 'x' }), false);
    expect(element().querySelector('button')).toBeNull();
  });

  it('deletes the copy once agreed', async () => {
    await render(async () => testClone());
    copies.abandonClone.and.resolveTo(testClone({ state: 'leaving' }));
    element().querySelector<HTMLButtonElement>('[data-testid="give-up-clone"]')!.click();
    await answered(fixture);
    expect(copies.abandonClone).toHaveBeenCalled();
    expect(text()).toContain('is being removed');
  });

  it('tells the page when it is done and when it is gone', async () => {
    await render(async () => testClone({ state: null }));
    expect(done).toHaveBeenCalled();
    TestBed.resetTestingModule();
    await render(async () => {
      throw new HttpErrorResponse({ status: 404, error: { message: 'Stack not found' } });
    });
    expect(gone).toHaveBeenCalled();
  });

  it('says that it could not be read, and reads it again when asked', async () => {
    let fails = true;
    await render(async () => {
      if (fails) throw new HttpErrorResponse({ status: 503 });
      return testClone();
    });
    expect(text()).toContain('Could not read how far this copy is');
    fails = false;
    element().querySelector<HTMLButtonElement>('[data-testid="not-read-again"] button')!.click();
    await answered(fixture);
    expect(text()).not.toContain('Could not read');
    expect(text()).toContain('40%');
  });
});
