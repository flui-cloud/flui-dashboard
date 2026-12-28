import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { AuthService as ApiAuthService } from '../../core/api/api/auth.service';
import { AuthService } from '../../core/services/auth.service';
import { InboxItemDto } from '../../core/api/model/inboxItemDto';
import { InboxStore } from '../../core/services/inbox.store';
import { PushService } from '../../core/services/push.service';
import { SandboxService } from '../../core/services/sandbox.service';
import {
  CLOSE_TAB,
  RETURN_TO_AGENT_DELAY_MS,
} from '../../features/components/agents/return-to-agent';
import { AgentProposal, PROPOSAL_STATUS } from '../../features/model/agent-cycle.models';
import { AgentCycleService } from '../../features/service/agent-cycle.service';
import { ConfirmService } from '../../ui/overlays/confirm';
import { COOLING_MS } from '../../features/components/agents/agent-requests.store';
import { ApprovalsScreen } from './approvals.screen';

const request = (id: string, over: Partial<AgentProposal> = {}): AgentProposal => ({
  id,
  keyId: 'k1',
  action: 'POST /applications/:id/restart',
  routePath: `/applications/${id}/restart`,
  binding: {},
  sentence: `restart ${id}`,
  offersAlways: false,
  status: PROPOSAL_STATUS.PENDING,
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
  createdAt: new Date().toISOString(),
  ...over,
});

describe('the approvals of the phone', () => {
  let fixture: ComponentFixture<ApprovalsScreen>;
  let cycle: jasmine.SpyObj<AgentCycleService>;
  let closeTab: jasmine.Spy;
  const stale = signal(false);
  const latest = signal<InboxItemDto[]>([]);
  const markRead = jasmine.createSpy('markRead').and.resolveTo();

  const all = (id: string): HTMLButtonElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`));
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const wait = (ms: number) => {
    jasmine.clock().tick(ms);
    fixture.detectChanges();
  };
  const settle = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    fixture.detectChanges();
  };
  const build = (list: AgentProposal[], query = {}) => {
    cycle.listProposals.and.returnValue(of(list));
    TestBed.configureTestingModule({
      imports: [ApprovalsScreen],
      providers: [
        provideRouter([]),
        { provide: AgentCycleService, useValue: cycle },
        {
          provide: PushService,
          useValue: { status: signal('none'), known: signal(true), look: async () => undefined },
        },
        { provide: SandboxService, useValue: { visitor: signal(null) } },
        { provide: CLOSE_TAB, useValue: closeTab },
        { provide: ConfirmService, useValue: { confirm: async () => true } },
        { provide: AuthService, useValue: { currentUser: signal(null) } },
        { provide: ApiAuthService, useValue: { apiKeysControllerListApiKeys: () => of([]) } },
        {
          provide: InboxStore,
          useValue: {
            latest,
            markRead,
            stale,
            problem: signal(null),
            show: () => undefined,
            load: async () => undefined,
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ proposalId: list[0]?.id })),
            snapshot: { queryParamMap: convertToParamMap(query) },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(ApprovalsScreen);
    fixture.detectChanges();
  };

  beforeEach(() => {
    jasmine.clock().install();
    stale.set(false);
    latest.set([]);
    markRead.calls.reset();
    closeTab = jasmine.createSpy('closeTab').and.returnValue(false);
    cycle = jasmine.createSpyObj<AgentCycleService>('AgentCycleService', [
      'listProposals',
      'estimate',
      'decide',
      'proposal',
    ]);
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    jasmine.clock().uninstall();
  });

  it('draws a request that arrives while the page is open, and drops one answered elsewhere', async () => {
    latest.set([]);
    build([]);
    await settle();
    expect(all('request').length).toBe(0);
    const heard = {
      id: 'i1',
      state: 'waiting',
      title: 'Restart api',
      link: '/agents/requests/api',
    };
    cycle.listProposals.and.returnValue(of([request('api')]));
    latest.set([heard as unknown as InboxItemDto]);
    await settle();
    expect(all('request').length).toBe(1);
    expect(all('waiting').length).toBe(0);
    cycle.listProposals.and.returnValue(of([]));
    latest.set([]);
    await settle();
    expect(all('request').length).toBe(0);
  });

  it('says the risks and the place of one that arrives, and waits before it can be approved', async () => {
    build([request('one')]);
    wait(COOLING_MS);
    expect(all('allow-once')[0].disabled).toBeFalse();
    const copy = request('copy', {
      risks: [
        { code: 'goes_elsewhere', message: 'It goes to project Trials.', level: 'risk' },
        { code: 'x', message: 'Anybody can open it.', level: 'risk' },
      ],
      destination: { project: 'Trials', cluster: 'second', sameAsOriginal: false },
    });
    cycle.listProposals.and.returnValue(of([copy, request('one')]));
    latest.set([{ id: 'i2', state: 'waiting', title: 'Copy' } as unknown as InboxItemDto]);
    await settle();
    expect(all('request').length).toBe(2);
    const arrived = all('request').find((r) => r.textContent?.includes('Restart copy'));
    expect(arrived?.textContent).toContain('Trials, second');
    expect(all('request-risk').map((r) => r.textContent?.trim())).toEqual([
      'It goes to project Trials.',
      'Anybody can open it.',
    ]);
    expect(all('allow-once').every((b) => b.disabled)).toBeTrue();
    all('allow-once').forEach((b) => b.click());
    expect(cycle.decide).not.toHaveBeenCalled();
    wait(COOLING_MS);
    expect(all('allow-once').some((b) => b.disabled)).toBeFalse();
  });

  it('lets no value of who asks pass for what Flui says under Details', () => {
    build([
      request('one', {
        target: { type: 'stack', id: 's-1', name: 'shop', clusterName: 'main' },
        parameters: [
          { name: 'Asked', value: 'yesterday' },
          { name: 'answer  by', value: '23:59' },
          { name: 'Cost', value: 'nothing' },
          { name: 'databases.db', value: 'copied as it is now', choice: true },
          { name: 'db', value: 'starts empty' },
          { name: 'replicas', value: '3' },
        ],
      }),
    ]);
    all('details')[0].click();
    fixture.detectChanges();
    const rows = Array.from(all('request-facts')[0].children).map((r) => r.textContent?.trim());
    expect(rows.slice(0, 7)).toEqual([
      'Resourceshop',
      'Clustermain',
      'Asked (sent)yesterday',
      'answer  by (sent)23:59',
      'Cost (sent)nothing',
      'db (sent)starts empty',
      'replicas3',
    ]);
  });

  it('does not let a second tap answer the request that took its place', async () => {
    build([request('one'), request('two')]);
    expect(all('allow-once').every((b) => b.disabled)).toBeTrue();
    wait(COOLING_MS);
    const answer = new Subject<never>();
    cycle.decide.and.returnValue(answer);
    cycle.listProposals.and.returnValue(of([request('two')]));
    cycle.proposal.and.returnValue(of(request('one', { status: PROPOSAL_STATUS.APPROVED })));
    all('allow-once')[0].click();
    await settle();
    expect(all('allow-once').every((b) => b.disabled)).toBeTrue();
    answer.next({} as never);
    await settle();
    expect(text()).toContain('Restart two');
    all('allow-once')[0].click();
    await settle();
    expect(cycle.decide).toHaveBeenCalledTimes(1);
    wait(COOLING_MS);
    expect(all('allow-once')[0].disabled).toBeFalse();
  });

  it('shows the price, and waits for it before it can be approved', () => {
    const price = new Subject<unknown>();
    cycle.estimate.and.returnValue(price as never);
    build([request('one', { estimateRef: '/price' })]);
    wait(COOLING_MS);
    expect(all('price')[0].textContent).toContain('Reading what it costs');
    expect(all('allow-once')[0].disabled).toBeTrue();
    expect(all('deny')[0].disabled).toBeFalse();
    price.next({ monthlyCost: '€8.49 / month' });
    fixture.detectChanges();
    expect(all('price')[0].textContent).toContain('€8.49 / month');
    expect(all('allow-once')[0].disabled).toBeFalse();
  });

  it('says so when the price could not be read', () => {
    cycle.estimate.and.returnValue(throwError(() => new Error('no')));
    build([request('one', { estimateRef: '/price' })]);
    expect(all('price')[0].textContent).toContain('could not be read');
  });

  it('says that nothing waits only when it was able to look', () => {
    build([]);
    expect(text()).toContain('Nothing waits for you');
    stale.set(true);
    fixture.detectChanges();
    expect(text()).not.toContain('Nothing waits for you');
    expect(all('stale').length).toBe(1);
  });

  it('sends back to the agent whoever came from there', async () => {
    cycle.decide.and.returnValue(of({}) as never);
    build([request('one')], { from: 'agent' });
    wait(COOLING_MS);
    all('allow-once')[0].click();
    await settle();
    expect(all('return-to-agent')[0].textContent).toContain('Back to your agent');
    wait(RETURN_TO_AGENT_DELAY_MS);
    expect(closeTab).toHaveBeenCalled();
    expect(all('return-to-agent')[0].textContent).toContain('Go back to your agent');
  });

  const item = (id: string, over: Partial<InboxItemDto>) =>
    ({
      id,
      title: id,
      kind: 'alert',
      state: 'attention',
      tone: 'error',
      read: false,
      archived: false,
      changedAt: new Date().toISOString(),
      ...over,
    }) as InboxItemDto;

  it('puts what went wrong above the rest until it has been opened', () => {
    latest.set([
      item('done', { state: 'done' }),
      item('new', { body: 'access denied', link: '/management/backup/overview' }),
      item('seen', { read: true }),
    ]);
    build([]);
    const alarms = fixture.nativeElement.querySelectorAll('[data-testid="alarm"]');
    expect(alarms.length).toBe(1);
    expect(alarms[0].textContent).toContain('access denied');
    expect(all('notice').length).toBe(2);
    expect(text()).not.toContain('Nothing waits for you');
  });

  it('shows the first of many alarms, all on request, and takes them as read at once', () => {
    latest.set(Array.from({ length: 7 }, (_, i) => item(`a${i}`, {})));
    build([]);
    expect(all('alarm').length).toBe(5);
    all('every-alarm')[0].click();
    fixture.detectChanges();
    expect(all('alarm').length).toBe(7);
    all('seen')[0].click();
    expect(markRead).toHaveBeenCalledOnceWith(['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
  });

  it('says where a copy goes, and where from when it is elsewhere', () => {
    const target = {
      type: 'stack',
      id: 's1',
      name: 'Shop — staging',
      projectName: 'Shop',
      clusterName: 'main',
    };
    build([
      request('s1', {
        sentence: 'copy stack Shop — staging',
        target,
        destination: { project: 'Trials', cluster: 'second', sameAsOriginal: false },
      }),
    ]);
    const card = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="request"]')!;
    expect(card.querySelector('.fa-card__label')?.textContent).toBe('Trials, second');
    expect(card.textContent).toContain('From Shop, main');
    expect(all('request-sentence')[0].textContent?.trim()).toBe('Copy stack Shop — staging');
  });
});
