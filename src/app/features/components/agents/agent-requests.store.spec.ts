import { signal } from '@angular/core';
import { InboxStore } from '../../../core/services/inbox.store';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import {
  AgentCommand,
  AgentProposal,
  COMMAND_STATUS,
  CommandStatus,
  PROPOSAL_STATUS,
  outcomeOf,
} from '../../model/agent-cycle.models';
import { AgentCycleService } from '../../service/agent-cycle.service';
import { AgentRequestsStore, LOOK_AGAIN_MS } from './agent-requests.store';

const command = (status: CommandStatus, finished = false): AgentCommand => ({
  id: 'cmd-1',
  status,
  finished,
  message: 'Why.',
});

const request = (over: Partial<AgentProposal> = {}): AgentProposal => ({
  id: 'p-1',
  action: 'POST /applications/:id/restart',
  sentence: 'restart my-api',
  offersAlways: true,
  status: PROPOSAL_STATUS.CONSUMED,
  decidedAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
  ...over,
});

describe('the requests on this device', () => {
  let cycle: jasmine.SpyObj<AgentCycleService>;
  let store: AgentRequestsStore;

  beforeEach(() => {
    cycle = jasmine.createSpyObj<AgentCycleService>('AgentCycleService', [
      'listProposals',
      'proposal',
      'decide',
      'check',
      'settle',
    ]);
    cycle.listProposals.and.returnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        AgentRequestsStore,
        { provide: InboxStore, useValue: { latest: signal([]) } },
        { provide: AgentCycleService, useValue: cycle },
      ],
    });
    store = TestBed.inject(AgentRequestsStore);
  });

  it('decides nothing by opening a link', () => {
    cycle.proposal.and.returnValue(
      of(request({ status: PROPOSAL_STATUS.PENDING, decidedAt: null })),
    );
    store.follow('p-1');
    store.load();
    expect(cycle.proposal).toHaveBeenCalledOnceWith('p-1');
    expect(cycle.decide).not.toHaveBeenCalled();
    expect(store.waiting().length).toBe(1);
  });

  it('does not let an older reading replace a newer one', () => {
    const slow = new Subject<AgentProposal[]>();
    cycle.listProposals.and.returnValue(slow);
    store.load();
    cycle.listProposals.and.returnValue(of([]));
    store.load();
    slow.next([request({ status: PROPOSAL_STATUS.PENDING, decidedAt: null })]);
    expect(store.waiting()).toEqual([]);
  });

  it('reads a request being carried out again until it is over', fakeAsync(() => {
    cycle.listProposals.and.returnValue(of([request({ command: command('RUNNING') })]));
    cycle.proposal.and.returnValues(
      of(request({ command: command('OBSERVING') })),
      of(request({ command: command('SUCCEEDED', true) })),
    );
    store.follow('p-1');
    store.load();
    tick(LOOK_AGAIN_MS);
    expect(outcomeOf(store.answered()!).label).toBe('Checking the result');
    tick(LOOK_AGAIN_MS);
    expect(outcomeOf(store.answered()!).label).toBe('Done');
    tick(LOOK_AGAIN_MS * 3);
    expect(cycle.proposal).toHaveBeenCalledTimes(2);
  }));

  it('shows the answer recorded from another device', () => {
    const open = request({ status: PROPOSAL_STATUS.PENDING, decidedAt: null });
    cycle.listProposals.and.returnValues(of([open]), of([request({ status: 'DENIED' })]));
    cycle.decide.and.returnValue(
      throwError(() => ({ status: 409, error: { message: 'It was already answered.' } })),
    );
    store.load();
    const done = jasmine.createSpy('done');
    store.answer({ id: 'p-1', decision: 'once' }, done);

    expect(done).not.toHaveBeenCalled();
    expect(store.answerError()).toBe('It was already answered.');
    expect(store.waiting()).toEqual([]);
    expect(outcomeOf(store.recent()[0]).label).toBe('Denied');
  });

  it('keeps an uncertain outcome on screen until somebody settles it', () => {
    const old = new Date(Date.now() - 5 * 86_400_000).toISOString();
    cycle.listProposals.and.returnValue(
      of([request({ decidedAt: old, command: command('UNCERTAIN') })]),
    );
    cycle.settle.and.returnValue(of(request({ command: command('SUCCEEDED', true) })));
    store.load();
    expect(store.recent().length).toBe(1);
    store.settle('p-1', true);
    expect(cycle.settle).toHaveBeenCalledOnceWith('p-1', true);
    expect(outcomeOf(store.recent()[0]).label).toBe('Done');
  });

  it('says when the linked request is not there', () => {
    cycle.proposal.and.returnValue(throwError(() => ({ status: 404 })));
    store.follow('p-9');
    store.load();
    expect(store.loadError()).toContain('not here');
  });

  it('has words for every state a command can be in', () => {
    for (const status of Object.values(COMMAND_STATUS)) {
      const said = outcomeOf(request({ command: command(status) }));
      expect(said.label.length).withContext(status).toBeGreaterThan(3);
      expect(said.detail).toBe('Why.');
    }
  });
});
