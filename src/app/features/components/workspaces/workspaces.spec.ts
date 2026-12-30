import { HttpErrorResponse } from '@angular/common/http';
import { Type, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { WorkspaceDto } from '../../../core/api/model/workspaceDto';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { AgentKeyProjectsService } from '../settings/agent-keys/agent-key-projects.service';
import { WorkspaceFormComponent } from './workspace-form.component';
import { WorkspaceJobFormComponent } from './workspace-job-form.component';
import { WorkspaceComponent } from './workspace.component';
import { AskFlui } from '../../service/ask-flui.service';
import { WorkspacesEveryoneComponent } from './workspaces-everyone.component';
import { WorkspacesComponent } from './workspaces.component';

const workspace = (over: Partial<WorkspaceDto> = {}): WorkspaceDto => ({
  id: 'ws-1',
  name: 'Mine',
  status: 'running',
  reason: null,
  statusSince: '2026-12-27T10:00:00Z',
  cluster: { id: 'c-1', name: 'main' },
  projects: [{ id: 'p-1', name: 'Shop' }],
  size: 'small',
  filesGb: 10,
  idleMinutes: 30,
  keepOn: false,
  running: [],
  terminals: [],
  jobsPaused: false,
  blocked: false,
  createdAt: '2026-12-27T10:00:00Z',
  chats: [],
  ...over,
});

const job = {
  id: 'j-1',
  name: 'Report',
  command: './report.sh',
  folder: '/work',
  schedule: '30 8 * * 1-5',
  timezone: 'Europe/Rome',
  enabled: true,
  lateMinutes: 30,
  timeoutMinutes: 60,
  nextAt: new Date(Date.now() + 3_600_000).toISOString(),
  last: null,
};

const options = {
  allowed: true,
  max: 2,
  sizes: [{ name: 'small', label: 'Small', cpus: 1, memoryMi: 1280 }],
  clusters: [
    { id: 'c-0', name: 'open', ready: false },
    { id: 'c-1', name: 'main', ready: true },
  ],
};

const refusal = (error: object) => throwError(() => new HttpErrorResponse({ status: 409, error }));

describe('Workspaces on screen', () => {
  let api: Record<string, jasmine.Spy>;
  let confirm: jasmine.Spy;
  let params: Record<string, string>;
  let manages: boolean;

  beforeEach(() => {
    params = { id: 'ws-1' };
    manages = false;
    const answers: Record<string, unknown> = {
      List: [workspace()],
      One: workspace(),
      Options: options,
      Agents: [
        { name: 'claude', label: 'Claude Code', maker: 'Anthropic', version: '2.1.0' },
        { name: 'pi', label: 'Pi', maker: 'Earendil', version: null },
      ],
      Folders: [{ path: '/work/shop', repository: true, branch: 'main', copyOf: null }],
      ListChats: [],
      ListJobs: [job],
      ListRuns: [],
      Destinations: [{ id: 'd-1', name: 'Store' }],
      ListCopies: [],
      All: [{ ...workspace(), owner: 'bob@example.test' }],
      Create: workspace(),
      Update: workspace(),
      CreateJob: job,
      UpdateJob: job,
    };
    api = {};
    for (const name of [
      ...Object.keys(answers),
      'Start',
      'Stop',
      'Remove',
      'Block',
      'Unblock',
      'PauseJobs',
      'ResumeJobs',
      'RemoveJob',
      'KeepCopies',
      'TakeCopy',
      'BringBack',
      'ForgetCopy',
    ]) {
      api[name] = jasmine.createSpy(name).and.returnValue(of(answers[name] ?? null));
    }
    confirm = jasmine.createSpy('confirm').and.resolveTo(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: WorkspacesService,
          useValue: Object.fromEntries(
            Object.entries(api).map(([name, spy]) => [`workspacesController${name}`, spy]),
          ),
        },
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
        { provide: PermissionService, useValue: { can: () => manages } },
        {
          provide: AgentKeyProjectsService,
          useValue: { list: () => of([{ id: 'p-1', name: 'Shop' }]) },
        },
        {
          provide: ActivatedRoute,
          useFactory: () => ({
            snapshot: {
              paramMap: convertToParamMap(params),
              queryParamMap: convertToParamMap({}),
            },
            paramMap: of(convertToParamMap(params)),
          }),
        },
      ],
    });
  });

  const settle = async (fixture: ComponentFixture<unknown>) => {
    for (let i = 0; i < 4; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve));
    }
    fixture.detectChanges();
  };
  const show = async <T>(page: Type<T>) => {
    const fixture = TestBed.createComponent(page);
    await settle(fixture);
    const host = fixture.nativeElement as HTMLElement;
    const find = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const press = async (id: string) => {
      find(id)!.click();
      await settle(fixture);
    };
    const type = (selector: string, value: string) => {
      const input = host.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    return { fixture, host, find, press, type };
  };

  it('looks without turning anything on', async () => {
    api['List'].and.returnValue(of([workspace({ status: 'stopped', reason: 'idle' })]));
    const { find, host } = await show(WorkspacesComponent);
    expect(find('state')!.textContent).toContain('Off');
    expect(find('news')).toBeNull();
    expect(host.textContent).not.toContain('Nobody was using it');
    expect(api['Start']).not.toHaveBeenCalled();
  });

  it('says why there can be none, and offers no way to make one', async () => {
    api['List'].and.returnValue(of([]));
    api['Options'].and.returnValue(of({ ...options, max: 0, allowed: false, clusters: [] }));
    const { find } = await show(WorkspacesComponent);
    expect(find('unavailable')!.textContent).toContain('turned off on this installation');
    expect(find('new')).toBeNull();
  });

  it('introduces the section to somebody who has none', async () => {
    expect((await show(WorkspacesComponent)).find('introduction')).toBeNull();
    api['List'].and.returnValue(of([]));
    const { find } = await show(WorkspacesComponent);
    expect(find('introduction')).not.toBeNull();
    expect(find('new')).not.toBeNull();
    api['List'].and.returnValue(refusal({ message: 'no' }));
    expect((await show(WorkspacesComponent)).find('introduction')).toBeNull();
  });

  it('offers one more only while there is room for one more', async () => {
    expect((await show(WorkspacesComponent)).find('new')).not.toBeNull();
    api['List'].and.returnValue(of([workspace(), workspace({ id: 'ws-2' })]));
    expect((await show(WorkspacesComponent)).find('new')).toBeNull();
  });

  it('names what is running before it ends it', async () => {
    api['Stop'].and.returnValues(
      refusal({ code: 'WORKSPACE_BUSY', running: ['claude'], jobs: 2 }),
      of(null),
    );
    const { press } = await show(WorkspacesComponent);
    await press('off');
    expect(confirm.calls.mostRecent().args[0].body).toContain('claude, 2 jobs');
    expect(api['Stop'].calls.allArgs()).toEqual([
      ['ws-1', {}],
      ['ws-1', { force: true }],
    ]);
  });

  it('leaves it running when the answer is no', async () => {
    confirm.and.resolveTo(false);
    api['Stop'].and.returnValue(refusal({ code: 'WORKSPACE_BUSY', running: ['claude'], jobs: 0 }));
    const { press } = await show(WorkspacesComponent);
    await press('off');
    expect(api['Stop']).toHaveBeenCalledTimes(1);
  });

  it('cannot be opened while an administrator blocks it', async () => {
    api['One'].and.returnValue(of(workspace({ blocked: true, status: 'stopped' })));
    const { find } = await show(WorkspaceComponent);
    expect(find('open')).toBeNull();
    expect(find('news')!.textContent).toContain('Stopped by an administrator');
  });

  it('asks an agent in the chosen folder, in its conversation or in its terminal', async () => {
    const go = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const { host, press, fixture } = await show(WorkspaceComponent);
    host.querySelectorAll<HTMLElement>('[data-testid="folder"]')[1].click();
    await settle(fixture);
    await press('agent-claude');
    expect(go.calls.mostRecent().args).toEqual([
      ['/workspaces', 'ws-1', 'chats', 'new'],
      { queryParams: { agent: 'claude', folder: '/work/shop' } },
    ]);
    await press('terminal-claude');
    expect(go.calls.mostRecent().args[1]).toEqual({
      queryParams: { t: 'claude-shop', folder: '/work/shop' },
      state: { opening: { do: 'run', agent: 'claude' } },
    });
    await press('agent-pi');
    expect(go.calls.mostRecent().args[1]).toEqual({
      queryParams: { t: 'pi' },
      state: { opening: { do: 'install', agent: 'pi' } },
    });
  });

  it('asks for the agents only of one that is on', async () => {
    api['One'].and.returnValue(of(workspace({ status: 'stopped' })));
    await show(WorkspaceComponent);
    expect(api['Agents']).not.toHaveBeenCalled();
  });

  it('shows jobs as held while they are paused', async () => {
    api['One'].and.returnValue(of(workspace({ jobsPaused: true })));
    const { find, press } = await show(WorkspaceComponent);
    expect(find('job')!.textContent).not.toContain('in ');
    await press('hold');
    expect(api['ResumeJobs']).toHaveBeenCalledOnceWith('ws-1');
  });

  it('chooses where backups go', async () => {
    const { press } = await show(WorkspaceComponent);
    await press('place');
    expect(api['KeepCopies']).toHaveBeenCalledOnceWith('ws-1', { destinationId: 'd-1' });
  });

  it('is made where the servers keep it apart, with no project unless chosen', async () => {
    params = {};
    const { type, press } = await show(WorkspaceFormComponent);
    type('#name', ' Mine ');
    await press('save');
    expect(api['Create'].calls.mostRecent().args[0]).toEqual({
      name: 'Mine',
      size: 'small',
      idleMinutes: 30,
      keepOn: false,
      projectIds: [],
      clusterId: 'c-1',
      filesGb: 10,
    });
  });

  it('says where a new one runs when there is nothing to choose, and why it cannot', async () => {
    delete params['id'];
    const { find } = await show(WorkspaceFormComponent);
    expect(find('where')!.textContent).toContain('main');
    api['Options'].and.returnValue(of({ ...options, clusters: [] }));
    const none = await show(WorkspaceFormComponent);
    expect(none.find('where')).toBeNull();
    expect(none.host.textContent).toContain('No cluster can run it yet');
  });

  it('is deleted only by its name', async () => {
    const { press } = await show(WorkspaceFormComponent);
    await press('delete');
    expect(confirm.calls.mostRecent().args[0].typeToConfirm).toBe('Mine');
    expect(api['Remove']).toHaveBeenCalledOnceWith('ws-1', { name: 'Mine' });
  });

  it('schedules a job as it was picked, and keeps the words of a refusal', async () => {
    api['CreateJob'].and.returnValue(refusal({ message: 'Too many jobs.' }));
    const { type, press, host } = await show(WorkspaceJobFormComponent);
    type('#name', 'Report');
    type('#command', './report.sh');
    await press('rhythm-weekdays');
    type('#time', '07:45');
    await press('save');
    expect(api['CreateJob'].calls.mostRecent().args[1]).toEqual(
      jasmine.objectContaining({ schedule: '45 7 * * 1-5', folder: '/work', lateMinutes: 30 }),
    );
    expect(host.textContent).toContain('Too many jobs.');
  });

  it('shows everyone’s only by name, owner and state', async () => {
    const { find, press } = await show(WorkspacesEveryoneComponent);
    expect(find('one')!.textContent).toContain('bob@example.test');
    await press('flip');
    expect(api['Block']).toHaveBeenCalledOnceWith('ws-1');
  });

  it('warns only where a server does not hold to the size', async () => {
    api['All'].and.returnValue(
      of([{ ...workspace(), owner: 'bob@example.test', sizeHeld: false }]),
    );
    expect((await show(WorkspacesEveryoneComponent)).find('unheld')).not.toBeNull();
    api['All'].and.returnValue(of([{ ...workspace(), owner: 'bob@example.test', sizeHeld: null }]));
    expect((await show(WorkspacesEveryoneComponent)).find('unheld')).toBeNull();
  });

  it('leads to everyone’s only those who manage the installation', async () => {
    expect((await show(WorkspacesComponent)).find('everyone')).toBeNull();
    manages = true;
    expect((await show(WorkspacesComponent)).find('everyone')).not.toBeNull();
  });
});
