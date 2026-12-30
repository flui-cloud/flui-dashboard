import { HttpErrorResponse } from '@angular/common/http';
import { Type, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { OperatorsService } from '../../../core/api/api/operators.service';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { OperatorDto } from '../../../core/api/model/operatorDto';
import { OperatorRunDto } from '../../../core/api/model/operatorRunDto';
import { AssistantModelSelectionService } from '../../service/assistant-model-selection.service';
import { AskFlui } from '../../service/ask-flui.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { AgentCycleService } from '../../service/agent-cycle.service';
import { WorkspaceHandoffService } from '../../service/workspace-handoff.service';
import { InferenceSettingsService } from '../../service/inference-settings.service';
import { OperatorFormComponent } from './operator-form.component';
import { OperatorLookComponent } from './operator-look.component';
import { OperatorRunComponent } from './operator-run.component';
import { OperatorsComponent } from './operators.component';

const APP = { id: 'app-1', name: 'shop' };

const operator = (over: Partial<OperatorDto> = {}): OperatorDto => ({
  id: 'op-1',
  name: 'Shop on call',
  applications: [APP],
  projects: [],
  watches: ['crash'],
  actions: ['restart'],
  limits: { runsPerDay: 20, tokensPerDay: 300_000, triesPerProblem: 2, pauseMinutes: 30 },
  today: { runs: 1, tokens: 0 },
  working: false,
  createdAt: '2026-12-27T10:00:00Z',
  ...over,
});

const run = (over: object = {}): OperatorRunDto =>
  ({
    id: 'run-1',
    operatorId: 'op-1',
    operatorName: 'Shop on call',
    application: APP,
    trigger: { kind: 'crash', title: 'Ran out of memory' },
    status: 'asked',
    looked: [{ label: 'Its logs', ok: true }],
    conclusion: { headline: 'Too little memory', cause: 'c', advice: null, verdict: 'asked' },
    request: {
      id: 'p-1',
      status: 'PENDING',
      sentence: 'restart application shop',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      offersAlways: false,
    },
    tokens: 10,
    createdAt: '2026-12-27T10:00:00Z',
    ...over,
  }) as unknown as OperatorRunDto;

describe('Operators on screen', () => {
  let api: jasmine.SpyObj<OperatorsService>;
  let cycle: jasmine.SpyObj<AgentCycleService>;
  let confirm: jasmine.Spy;
  let params: Record<string, string>;
  let workspaces: object[];

  beforeEach(() => {
    params = {};
    workspaces = [];
    api = jasmine.createSpyObj<OperatorsService>('OperatorsService', [
      'operatorsControllerList',
      'operatorsControllerRuns',
      'operatorsControllerOneRun',
      'operatorsControllerOptions',
      'operatorsControllerApplications',
      'operatorsControllerCreate',
      'operatorsControllerUpdate',
      'operatorsControllerRemove',
      'operatorsControllerRun',
      'operatorsControllerSuspend',
      'operatorsControllerResume',
    ]);
    const given = api as unknown as Record<string, jasmine.Spy>;
    given['operatorsControllerList'].and.returnValue(of([operator()]));
    given['operatorsControllerRuns'].and.returnValue(of([run()]));
    given['operatorsControllerOneRun'].and.returnValue(of(run()));
    given['operatorsControllerApplications'].and.returnValue(of([APP, { id: 'app-2', name: 'x' }]));
    given['operatorsControllerRun'].and.returnValue(of(run()));
    for (const name of ['Create', 'Update', 'Suspend', 'Resume'])
      given[`operatorsController${name}`].and.returnValue(of(operator()));
    given['operatorsControllerRemove'].and.returnValue(of(null));
    given['operatorsControllerOptions'].and.returnValue(
      of({
        watches: [
          { name: 'crash', label: 'An application stops' },
          { name: 'alert', label: 'An alert starts' },
        ],
        actions: [{ name: 'restart', label: 'Restart' }],
        limits: [{ name: 'runsPerDay', min: 1, max: 100, usual: 20 }],
        max: 10,
      }),
    );
    cycle = jasmine.createSpyObj<AgentCycleService>('AgentCycleService', ['decide']);
    cycle.decide.and.returnValue(of({}) as never);
    confirm = jasmine.createSpy('confirm').and.resolveTo(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: OperatorsService, useValue: api },
        { provide: AgentCycleService, useValue: cycle },
        { provide: ConfirmService, useValue: { confirm } },
        {
          provide: AskFlui,
          useValue: {
            ready: signal(true),
            unable: signal(false),
            busy: signal(false),
            asked: signal(0),
          },
        },
        {
          provide: WorkspacesService,
          useValue: { workspacesControllerList: () => of(workspaces) },
        },
        {
          provide: AssistantModelSelectionService,
          useValue: { pickerOptions: signal([{ label: 'Usual', opts: undefined }]) },
        },
        {
          provide: InferenceSettingsService,
          useValue: { loadProviders: () => null, loadConnections: () => null },
        },
        {
          provide: ActivatedRoute,
          useFactory: () => ({
            paramMap: of(convertToParamMap(params)),
            snapshot: { paramMap: convertToParamMap(params) },
          }),
        },
      ],
    });
  });

  async function open<T>(page: Type<T>): Promise<ComponentFixture<T>> {
    const fixture = TestBed.createComponent(page);
    fixture.detectChanges();
    await settle(fixture);
    return fixture;
  }

  async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  const el = (fixture: ComponentFixture<unknown>, id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      `[data-testid="${id}"]`,
    );

  describe('the list', () => {
    it('introduces Operators only to somebody who never had one', async () => {
      const list = api.operatorsControllerList as jasmine.Spy;
      const runs = api.operatorsControllerRuns as jasmine.Spy;
      const seen = async () => {
        const page = await open(OperatorsComponent);
        const there = !!el(page, 'introduction');
        const offered = !!el(page, 'new');
        const text = page.nativeElement.textContent;
        page.destroy();
        return { there, offered, text };
      };
      expect((await seen()).there).toBeFalse();
      list.and.returnValue(of([]));
      const past = await seen();
      expect(past.there).toBeFalse();
      expect(past.text).toContain('No Operator is on watch');
      runs.and.returnValue(of([]));
      const first = await seen();
      expect(first.there).toBeTrue();
      expect(first.offered).toBeTrue();
      list.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
      expect((await seen()).there).toBeFalse();
    });

    it('looks straight away when there is one application', async () => {
      const go = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      const page = await open(OperatorsComponent);
      el(page, 'look')!.click();
      await settle(page);
      expect(api.operatorsControllerRun).toHaveBeenCalledWith('op-1', { applicationId: 'app-1' });
      expect(go).toHaveBeenCalledWith(['/operators/runs', 'run-1']);
      page.destroy();
    });

    it('asks which one when it looks after several', async () => {
      api.operatorsControllerList.and.returnValue(
        of([operator({ projects: [{ id: 'pr', name: 'web' }] })]) as never,
      );
      const go = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      const page = await open(OperatorsComponent);
      el(page, 'look')!.click();
      expect(go).toHaveBeenCalledWith(['/operators', 'op-1', 'look']);
      expect(api.operatorsControllerRun).not.toHaveBeenCalled();
      page.destroy();
    });

    it('offers only to resume one that is paused', async () => {
      api.operatorsControllerList.and.returnValue(
        of([operator({ suspendedReason: 'person' })]) as never,
      );
      const page = await open(OperatorsComponent);
      expect(el(page, 'look')).toBeNull();
      expect(el(page, 'suspend')).toBeNull();
      el(page, 'resume')!.click();
      expect(api.operatorsControllerResume).toHaveBeenCalledWith('op-1');
      page.destroy();
    });

    it('says what the server said when something is refused', async () => {
      api.operatorsControllerSuspend.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'Not now' } })),
      );
      const page = await open(OperatorsComponent);
      el(page, 'suspend')!.click();
      await settle(page);
      expect(page.nativeElement.textContent).toContain('Not now');
      page.destroy();
    });
  });

  describe('one run', () => {
    beforeEach(() => (params = { id: 'run-1' }));

    it('answers the request it shows', async () => {
      const page = await open(OperatorRunComponent);
      expect(el(page, 'allow-always')).toBeNull();
      el(page, 'allow')!.click();
      await settle(page);
      expect(cycle.decide).toHaveBeenCalledWith('p-1', 'once', undefined);
      page.destroy();
    });

    it('says the risk and the place Flui declares, before the answer', async () => {
      const asked = run().request as object;
      const risks = [{ code: 'x', message: 'Names are copied as they are.', level: 'risk' }];
      const destination = { project: 'Trials', cluster: 'second', sameAsOriginal: false };
      api.operatorsControllerOneRun.and.returnValue(
        of(run({ request: { ...asked, risks, destination, consequence: 'All.' } })) as never,
      );
      const page = await open(OperatorRunComponent);
      expect(el(page, 'request-risk')?.textContent).toContain('Names are copied');
      expect(el(page, 'step-asked')?.textContent).toContain('Trials, second');
      page.destroy();
    });

    it('keeps all that was asked once its risks are gone with the answer', async () => {
      const clause = 'in project "Trials", on cluster "second", not the one of the original';
      const request = {
        ...run().request,
        status: 'DENIED',
        sentence: `copy stack shop — ${clause}`,
        clause,
        risks: [{ code: 'goes_elsewhere', message: 'It goes to project Trials.', level: 'risk' }],
        destination: { project: 'Trials', cluster: 'second', sameAsOriginal: false },
      };
      api.operatorsControllerOneRun.and.returnValue(of(run({ request })) as never);
      const page = await open(OperatorRunComponent);
      expect(el(page, 'request-risk')).toBeNull();
      expect(el(page, 'step-asked')?.textContent).toContain('In project "Trials", on cluster');
      page.destroy();
    });

    it('sends nothing when the person changes their mind', async () => {
      confirm.and.resolveTo(false);
      const asked = run().request as object;
      api.operatorsControllerOneRun.and.returnValue(
        of(run({ request: { ...asked, consequence: 'It stops for a moment.' } })) as never,
      );
      const page = await open(OperatorRunComponent);
      el(page, 'allow')!.click();
      await settle(page);
      expect(confirm).toHaveBeenCalled();
      expect(cycle.decide).not.toHaveBeenCalled();
      page.destroy();
    });

    it('takes the buttons away once it is answered', async () => {
      const command = { id: 'c', status: 'SUCCEEDED', finished: true };
      api.operatorsControllerOneRun.and.returnValue(
        of(run({ request: { ...run().request, status: 'CONSUMED', command } })) as never,
      );
      const page = await open(OperatorRunComponent);
      expect(el(page, 'allow')).toBeNull();
      expect(el(page, 'step-result')).not.toBeNull();
      page.destroy();
    });

    it('says so when it is gone', async () => {
      api.operatorsControllerOneRun.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 404 })),
      );
      const page = await open(OperatorRunComponent);
      expect(page.nativeElement.textContent).toContain('Nothing here any more');
      page.destroy();
    });
  });

  describe('setting one up', () => {
    it('cannot be saved without a name and something to look after', async () => {
      const page = await open(OperatorFormComponent);
      expect(el(page, 'save')!.disabled).toBeTrue();
      const form = page.componentInstance as unknown as {
        name: { set(v: string): void };
        applicationIds: { set(v: string[]): void };
      };
      form.name.set(' Night ');
      form.applicationIds.set(['app-1']);
      page.detectChanges();
      spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
      el(page, 'save')!.click();
      await settle(page);
      const body = api.operatorsControllerCreate.calls.mostRecent().args[0];
      expect(body).toEqual(
        jasmine.objectContaining({
          name: 'Night',
          applicationIds: ['app-1'],
          watches: ['crash', 'alert'] as never,
          actions: [],
          limits: { runsPerDay: 20 } as never,
        }),
      );
    });

    it('starts from what is there when it changes one', async () => {
      params = { id: 'op-1' };
      const page = await open(OperatorFormComponent);
      spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
      el(page, 'save')!.click();
      await settle(page);
      const [id, body] = api.operatorsControllerUpdate.calls.mostRecent().args;
      expect(id).toBe('op-1');
      expect(body).toEqual(
        jasmine.objectContaining({ name: 'Shop on call', actions: ['restart'] as never }),
      );
    });
  });

  it('sends the question with the application that was picked', async () => {
    params = { id: 'op-1' };
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const page = await open(OperatorLookComponent);
    expect(el(page, 'look')!.disabled).toBeTrue();
    page.nativeElement.querySelector('.fl-choice').click();
    page.detectChanges();
    page.nativeElement.querySelector('#question').value = ' Why slow? ';
    el(page, 'look')!.click();
    await settle(page);
    expect(api.operatorsControllerRun).toHaveBeenCalledWith('op-1', {
      applicationId: 'app-1',
      question: 'Why slow?',
    });
  });

  it('carries what it found to the terminal, without a word of it in the address', async () => {
    params = { id: 'run-1' };
    workspaces = [{ id: 'ws-1', blocked: false }];
    const go = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const page = await open(OperatorRunComponent);
    el(page, 'take-to-workspace')!.click();
    expect(go).toHaveBeenCalledOnceWith(['/workspaces', 'ws-1', 'terminal']);
    expect(TestBed.inject(WorkspaceHandoffService).carried()?.text).toContain('Too little memory');
  });

  it('offers no terminal to somebody without a Workspace', async () => {
    params = { id: 'run-1' };
    expect(el(await open(OperatorRunComponent), 'take-to-workspace')).toBeNull();
  });
});
