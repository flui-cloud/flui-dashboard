import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Decision, PendingAction } from '../../features/service/assistant.service';
import { ARMED_AFTER_MS, ChatAsk } from './chat-ask';

const action = (id: string, over: Partial<PendingAction> = {}): PendingAction => ({
  toolCallId: id,
  name: 'app_restart',
  arguments: { id },
  tier: 'write',
  label: 'Restart shop',
  groupKey: 'app_restart:shop',
  ...over,
});

const raised = (id: string, over: Partial<NonNullable<PendingAction['request']>>) =>
  action(id, {
    groupKey: id,
    request: { proposalId: id, sentence: 'add a server to main', ...over },
  } as Partial<PendingAction>);

describe('what the assistant asks on the phone', () => {
  let fixture: ComponentFixture<ChatAsk>;
  let router: jasmine.SpyObj<Router>;
  let decided: Decision[];

  const find = <T extends HTMLElement>(id: string) =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as T | null;
  const all = (id: string): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`));
  const wait = (ms: number) => {
    jasmine.clock().tick(ms);
    fixture.detectChanges();
  };
  const build = (pending: PendingAction[]) => {
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    TestBed.configureTestingModule({
      imports: [ChatAsk],
      providers: [{ provide: Router, useValue: router }],
    });
    fixture = TestBed.createComponent(ChatAsk);
    fixture.componentRef.setInput('pending', pending);
    decided = [];
    fixture.componentInstance.decided.subscribe((d) => decided.push(d));
    fixture.detectChanges();
  };

  beforeEach(() => jasmine.clock().install());
  afterEach(() => jasmine.clock().uninstall());

  it('shows every action the answer covers, also those that go together', () => {
    build([action('api'), action('web')]);
    wait(ARMED_AFTER_MS);
    expect(find('ask-count')?.textContent).toContain('2 things to approve');
    expect(all('ask-facts').map((f) => f.textContent?.trim())).toEqual(['idapi', 'idweb']);
    expect(find('approve')?.textContent).toContain('Approve all 2');
    find('approve')!.click();
    expect(decided).toEqual([{ approved: ['api', 'web'] }]);
  });

  it('keeps behind Details only what the title already tells', () => {
    build([
      action('one', {
        arguments: { id: 'c2c823f4-dd01-4603-83fd-d43aa02ab5a1', replicas: 3 },
        told: ['id'],
      }),
    ]);
    expect(find('ask-facts')?.textContent?.trim()).toBe('replicas3');
    find('details')!.click();
    fixture.detectChanges();
    expect(find('ask-facts')?.textContent).toContain('c2c823f4');
  });

  it('shows an id the title does not stand for', () => {
    build([action('two', { arguments: { endpointId: 'e-1' }, told: [] })]);
    expect(find('ask-facts')?.textContent).toContain('e-1');
  });

  it('does not take the tap that was meant for what it covered', () => {
    build([action('api')]);
    find('approve')!.click();
    find('deny')!.click();
    expect(decided).toEqual([]);
    wait(ARMED_AFTER_MS);
    fixture.componentRef.setInput('pending', [action('other')]);
    fixture.detectChanges();
    find('approve')!.click();
    expect(decided).toEqual([]);
    wait(ARMED_AFTER_MS);
    find('approve')!.click();
    expect(decided).toEqual([{ approved: ['other'] }]);
  });

  it('says there is a cost, and leads to where it is written', () => {
    build([
      raised('p1', {
        estimateNote: 'You are NOT being shown it',
        decideUrl: 'https://other.test/agents/requests/p1',
      }),
    ]);
    expect(find('ask-price')?.textContent).toContain('This has a cost.');
    expect(fixture.nativeElement.textContent).not.toContain('NOT being shown');
    find('ask-price')!.querySelector('button')!.click();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/agents/requests/p1');
  });

  it('says with what and at which risk, and keeps the rest behind Details', () => {
    build([
      raised('p1', {
        sentence: 'make a permanent copy of stack shop with its real data — copying "db"',
        clause: 'copying "db"',
        risks: [{ code: 'x', message: 'Whoever may use it can read it.', level: 'risk' }],
        consequence: 'All the words of the API.',
      }),
    ]);
    expect(find('ask')?.textContent).toContain('Make a permanent copy of stack shop');
    expect(find('ask-how')?.textContent).toContain('Copying "db"');
    expect(all('request-risk').length).toBe(1);
    expect(find('ask-more')).toBeNull();
    find('details')!.click();
    fixture.detectChanges();
    expect(find('ask-more')?.textContent).toContain('All the words of the API.');
  });

  it('waits for the name of what is removed', () => {
    build([raised('p1', { nameToType: 'shop' })]);
    wait(ARMED_AFTER_MS);
    expect(find<HTMLButtonElement>('approve')!.disabled).toBeTrue();
    const field = find<HTMLInputElement>('cycle-name')!;
    field.value = 'shop';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    find('approve')!.click();
    expect(decided).toEqual([{ approved: ['p1'], typedNames: { p1: 'shop' } }]);
  });

  it('can be put aside without answering, and comes back', () => {
    build([action('api')]);
    wait(ARMED_AFTER_MS);
    fixture.nativeElement
      .querySelector('[role=dialog]')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(find('approve')).toBeNull();
    expect(decided).toEqual([]);
    find('ask-again')!.click();
    fixture.detectChanges();
    expect(find<HTMLButtonElement>('approve')!.disabled).toBeTrue();
  });

  it('says the risk Flui declares, not the one the values tell, and where it goes', () => {
    build([
      action('copy', {
        arguments: { withoutAnonymization: false, stopOriginal: null },
        request: {
          proposalId: 'p1',
          sentence: 'copy stack Shop — staging — called "x"',
          clause: 'called "x"',
          risks: [{ code: 'x', message: 'Names are copied as they are.', level: 'risk' }],
          destination: { project: 'Trials', cluster: 'second', sameAsOriginal: false },
          consequence: 'All the words.',
        },
      }),
    ]);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h2')?.textContent).toContain('Copy stack Shop — staging?');
    expect(all('request-risk').map((e) => e.textContent?.trim())).toEqual([
      'Names are copied as they are.',
    ]);
    expect(find('request-choices')?.textContent).toContain('Trials, second');
    expect(find('request-choices')?.textContent).toContain('not where the original is');
    expect(el.textContent).not.toContain('All the words.');
  });
});
