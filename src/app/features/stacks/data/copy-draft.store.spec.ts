import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { testInstancePlan } from '../testing/copy-fixture';
import type { CopyChoices, CopyPlan } from './copy-draft';
import { CopyDraftStore } from './copy-draft.store';

describe('preparing a copy', () => {
  let store: CopyDraftStore;
  let ask: jasmine.Spy<(choices: CopyChoices) => Promise<CopyPlan>>;
  const masked = signal(false);
  const settle = async () => {
    TestBed.tick();
    await new Promise((done) => setTimeout(done));
  };

  beforeEach(async () => {
    masked.set(false);
    TestBed.configureTestingModule({
      providers: [CopyDraftStore, { provide: MaskModeService, useValue: { enabled: masked } }],
    });
    store = TestBed.inject(CopyDraftStore);
    ask = jasmine.createSpy('ask').and.callFake(async () => testInstancePlan());
    store.start(ask, () => 'refused');
    await settle();
  });

  it('can be made once the API says so', () => {
    expect(store.mayMake()).toBeTrue();
  });

  it('asks again with the version, and waits while it has no name', async () => {
    store.setVersion('web', { from: 'branch', ref: '' });
    expect(store.mayMake()).toBeFalse();
    ask.calls.reset();
    store.setVersion('web', { from: 'branch', ref: 'main' });
    await settle();
    expect(ask).toHaveBeenCalledOnceWith({
      versions: [{ component: 'web', from: 'branch', ref: 'main' }],
    });
    expect(store.mayMake()).toBeTrue();
  });

  it('ignores an answer that comes after a newer question', async () => {
    let late: (plan: CopyPlan) => void = () => undefined;
    ask.and.returnValues(
      new Promise<CopyPlan>((done) => (late = done)),
      Promise.resolve(testInstancePlan({ fingerprint: 'new' })),
    );
    store.setCluster('c2');
    store.setCluster('c3');
    await settle();
    late(testInstancePlan({ fingerprint: 'old', possible: false }));
    await settle();
    expect(store.plan()?.fingerprint).toBe('new');
    expect(store.mayMake()).toBeTrue();
  });

  it('is not made while the last question failed, or while a value is half given', async () => {
    ask.and.rejectWith(new Error('down'));
    await store.replan();
    expect(store.error()).toBe('refused');
    expect(store.mayMake()).toBeFalse();
    ask.and.resolveTo(testInstancePlan());
    store.replace('web', 'LOG_LEVEL');
    await store.replan();
    store.answer(store.asks()[0], { use: 'value', value: '' });
    expect(store.mayMake()).toBeFalse();
    store.answer(store.asks()[0], { use: 'value', value: 'debug' });
    expect(store.mayMake()).toBeTrue();
    expect(store.choices().answers).toEqual([
      { component: 'web', name: 'LOG_LEVEL', use: 'value', value: 'debug' },
    ]);
  });

  it('asks nothing while names are hidden', async () => {
    masked.set(true);
    ask.calls.reset();
    await store.replan();
    expect(ask).not.toHaveBeenCalled();
    expect(store.mayMake()).toBeFalse();
  });
});
