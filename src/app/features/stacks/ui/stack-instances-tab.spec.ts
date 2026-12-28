import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CopiesService, Instance } from '../data/copies.service';
import { StackAccess } from '../data/stack-access';
import { StackPageStore } from '../data/stack-page.store';
import { answered, testInstance, testRealData } from '../testing/copy-fixture';
import { inView } from '../testing/in-view';
import { testStack } from '../testing/stack-fixture';
import { StackInstancesTab } from './stack-instances-tab';

describe('the temporary instances of a stack', () => {
  let fixture: ComponentFixture<StackInstancesTab>;
  let stack = testStack();
  let mayChange = true;
  const byId = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`);

  beforeEach(() => {
    stack = testStack();
    mayChange = true;
  });
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const create = () =>
    (fixture.nativeElement as HTMLElement).querySelector('[data-testid="new-instance"]');

  async function render(instances: () => Promise<Instance[]>, mayCopy = true): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CopiesService, useValue: { instances } },
        { provide: StackPageStore, useValue: { stack: signal(stack), mayChange: () => mayChange } },
        { provide: StackAccess, useValue: { mayCopyThis: () => mayCopy } },
      ],
    });
    fixture = TestBed.createComponent(StackInstancesTab);
    fixture.detectChanges();
    await answered(fixture);
  }

  it('lists each with its version, its end and its address', async () => {
    await render(async () => [
      testInstance({
        addresses: [{ component: 'web', url: 'https://try.example.com' }],
        versions: [{ component: 'web', from: 'branch', ref: 'main', digest: null, commit: null }],
      }),
      testInstance({ id: 'i2', name: 'Shop (z)', state: 'removing', removalAskedAt: 'x' }),
    ]);
    expect(text()).toContain('web: Branch main');
    expect(text()).toContain('in 2 days');
    expect(text()).toContain('https://try.example.com');
    expect(text()).toContain('Being removed');
    expect(create()).not.toBeNull();
  });

  it('marks those that hold data of the original', async () => {
    await render(async () => [
      testInstance({ realData: testRealData() }),
      testInstance({ id: 'i2', realData: testRealData({ notAnonymized: true }) }),
      testInstance({ id: 'i3', realData: testRealData({ state: 'cleared' }) }),
      testInstance({ id: 'i4', state: 'removed', realData: testRealData() }),
    ]);
    const marks = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '[data-testid="real-mark"]',
    );
    expect(Array.from(marks, (m) => m.textContent?.trim())).toEqual([
      'Real data',
      'Real data, not anonymized',
    ]);
  });

  it('explains what they are when there is none, and offers one only to who may', async () => {
    await render(async () => []);
    expect(text()).toContain('A copy of this stack, to try');
    expect(create()).not.toBeNull();
  });

  it('offers none to somebody who may not create applications', async () => {
    await render(async () => [], false);
    expect(create()).toBeNull();
  });

  it('says so with an API that has none', async () => {
    await render(async () => {
      throw new HttpErrorResponse({ status: 404, error: { message: 'Cannot GET /x' } });
    });
    expect(text()).toContain('cannot copy stacks yet');
  });

  it('keeps the list and says so when it cannot be read again', async () => {
    let fails = false;
    await render(async () => {
      if (fails) throw new HttpErrorResponse({ status: 503 });
      return [testInstance()];
    });
    fails = true;
    (fixture.componentInstance as unknown as { answer: { reload(): void } }).answer.reload();
    await answered(fixture);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('[data-testid="instance-row"]')).toHaveSize(1);
    fails = false;
    root.querySelector<HTMLButtonElement>('[data-testid="not-read-again"] button')!.click();
    await answered(fixture);
    expect(root.querySelector('[data-testid="not-read-again"]')).toBeNull();
  });

  it('says when one goes sooner because its pull request is closed', async () => {
    await render(async () => [
      testInstance({ goesAwayAt: new Date(Date.now() + 5.5 * 3_600_000).toISOString() }),
    ]);
    expect(text()).toContain('in 5 hours');
    expect(text()).toContain('Its pull request is closed');
  });

  it('stays a table to who hears it, each value with its name, also as cards', async () => {
    const addresses = [{ component: 'web', url: 'https://try.example.com' }];
    await render(async () => [testInstance({ addresses })]);
    const table = (fixture.nativeElement as HTMLElement).querySelector('table')!;
    expect(table.getAttribute('role')).toBe('table');
    const cells = [...table.querySelectorAll('td')];
    expect(cells.map((cell) => cell.getAttribute('role'))).toEqual(['cell', 'cell', 'cell']);
    expect(cells.map((cell) => cell.dataset['label'])).toEqual(['Status', 'Goes away', 'Address']);
    expect(table.querySelector('tbody th')!.getAttribute('role')).toBe('rowheader');
  });

  it('says beside the addresses that anybody can open them', async () => {
    const addresses = [{ component: 'web', url: 'https://try.example.com' }];
    await render(async () => [testInstance({ addresses })]);
    expect(byId('open-to-anybody')).toBeNull();
    TestBed.resetTestingModule();
    const usedByAnybody = ['"mail" of the original'];
    await render(async () => [testInstance({ addresses, signIn: false, usedByAnybody })]);
    expect(byId('open-to-anybody')!.textContent).toContain('without signing in');
    expect(byId('open-to-anybody')!.textContent).toContain('and use "mail" of the original');
    expect(inView(byId('open-to-anybody')!)).toBe('Open to anybody');
    TestBed.resetTestingModule();
    await render(async () => [
      testInstance({ state: 'preparing', addresses: null, signIn: false }),
    ]);
    expect(
      fixture.nativeElement.querySelector('th[scope="row"] [data-testid="opens"]'),
    ).not.toBeNull();
  });

  it('says what new ones start with, and lets only who may change it', async () => {
    stack = testStack({
      instanceDefaults: {
        hours: 48,
        signIn: false,
        network: {
          mode: 'listed',
          addresses: [{ address: '198.51.100.7', ports: [{ port: 443, protocol: 'TCP' }] }],
        },
      },
    });
    await render(async () => []);
    const said = byId('instance-defaults')!.textContent!;
    expect(said).toContain('2 days');
    expect(said).toContain('Only some addresses');
    expect(said).toContain('without signing in, unless they share applications with this stack');
    expect(byId('reaches')!.textContent).toContain('198.51.100.7');
    expect(byId('change-defaults')).not.toBeNull();
    TestBed.resetTestingModule();
    mayChange = false;
    await render(async () => []);
    expect(byId('change-defaults')).toBeNull();
  });

  it('says nothing of that with an API that has none', async () => {
    stack = { ...testStack(), instanceDefaults: undefined as never };
    await render(async () => []);
    expect(byId('instance-defaults')).toBeNull();
  });
});
