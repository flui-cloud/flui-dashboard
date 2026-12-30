import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { handoffOfChat } from '../../model/chat-handoff.models';
import { ClaudeCodeService } from '../../service/claude-code.service';
import { WorkspaceActions } from './workspace-actions';
import { WorkspaceClaudeComponent } from './workspace-claude.component';

const place = (id: string, projects: { id: string; name: string }[], over = {}) => ({
  id,
  name: id,
  status: 'running',
  blocked: false,
  projects,
  ...over,
});
const SHOP = [{ id: 'p', name: 'Shop' }];

describe('The way to Claude Code', () => {
  let api: jasmine.SpyObj<WorkspacesService>;
  let confirm: jasmine.Spy;
  let router: Router;

  beforeEach(() => {
    api = jasmine.createSpyObj('WorkspacesService', [
      'workspacesControllerList',
      'workspacesControllerOptions',
      'workspacesControllerCloseTerminal',
    ]);
    api.workspacesControllerOptions.and.returnValue(
      of({ allowed: true, max: 2, claudePlanInChat: false }) as never,
    );
    confirm = jasmine.createSpy('confirm');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: WorkspacesService, useValue: api },
        { provide: SandboxService, useValue: { guest: () => false } },
        { provide: ConfirmService, useValue: { confirm } },
      ],
    });
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
  });

  const shown = async (list: unknown[]) => {
    api.workspacesControllerList.and.returnValue(of(list) as never);
    const fixture = TestBed.createComponent(WorkspaceClaudeComponent);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('goes straight there with one Workspace that sees a project', async () => {
    await shown([place('a', SHOP)]);
    expect(router.navigate).toHaveBeenCalledWith(
      ['/workspaces', 'a', 'terminal'],
      jasmine.objectContaining({
        queryParams: { t: 'claude' },
        state: { opening: { do: 'run', agent: 'claude' } },
      }),
    );
  });

  it('says first that one without a project sees no apps', async () => {
    const page = await shown([place('a', [])]);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(page.querySelector('[data-testid="choose-projects"]')).not.toBeNull();
  });

  it('asks which one when there are more, without those that are blocked', async () => {
    const page = await shown([place('a', SHOP), place('b', []), place('c', [], { blocked: true })]);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(page.querySelectorAll('[data-testid="place"]').length).toBe(2);
  });

  it('sets up the first one when there is none', async () => {
    await shown([]);
    expect(router.navigate).toHaveBeenCalledWith(['/workspaces/new'], {
      replaceUrl: true,
      queryParams: { for: 'claude' },
    });
  });

  it('opens its conversation in Flui only where a plan is let in', async () => {
    api.workspacesControllerOptions.and.returnValue(
      of({ allowed: true, max: 2, claudePlanInChat: true }) as never,
    );
    await shown([place('a', SHOP)]);
    expect(router.navigate).toHaveBeenCalledWith(['/workspaces', 'a', 'chats', 'new'], {
      replaceUrl: true,
      queryParams: { agent: 'claude' },
    });
  });

  it('is offered only to whoever may have a Workspace', async () => {
    api.workspacesControllerOptions.and.returnValue(of({ allowed: false, max: 2 }) as never);
    const claude = TestBed.inject(ClaudeCodeService);
    await claude.look();
    expect(claude.offered()).toBeFalse();
  });

  describe('Closing a terminal', () => {
    const refused = (code: string) =>
      throwError(() => new HttpErrorResponse({ status: 409, error: { code } }));

    it('asks only when something runs, and ends it only on a yes', async () => {
      const actions = TestBed.inject(WorkspaceActions);
      api.workspacesControllerCloseTerminal.and.returnValue(of({}) as never);
      expect(await actions.closeTerminal('a', 'main')).toBeTrue();
      expect(confirm).not.toHaveBeenCalled();

      api.workspacesControllerCloseTerminal.and.returnValue(refused('WORKSPACE_BUSY') as never);
      confirm.and.resolveTo(false);
      expect(await actions.closeTerminal('a', 'claude')).toBeFalse();
      expect(api.workspacesControllerCloseTerminal).toHaveBeenCalledTimes(2);

      confirm.and.callFake(() => {
        api.workspacesControllerCloseTerminal.and.returnValue(of({}) as never);
        return Promise.resolve(true);
      });
      expect(await actions.closeTerminal('a', 'claude')).toBeTrue();
      expect(api.workspacesControllerCloseTerminal.calls.mostRecent().args).toEqual([
        'a',
        'claude',
        { force: true },
      ] as never);
    });

    it('has nothing left to close in a Workspace that is off', async () => {
      api.workspacesControllerCloseTerminal.and.returnValue(refused('WORKSPACE_IS_OFF') as never);
      expect(await TestBed.inject(WorkspaceActions).closeTerminal('a', 'main')).toBeTrue();
    });
  });
});

describe('What goes from the chat to a terminal', () => {
  const user = (content: string) => ({ role: 'user', content });
  const flui = (content: string) => ({ role: 'assistant', content });

  it('is the end of the conversation, each part told apart', () => {
    const { title, text } = handoffOfChat([
      user('one'),
      flui('1'),
      user('two'),
      flui('2'),
      user('three'),
      flui('3'),
      user('Why is\nthe shop slow?'),
      flui('It is short of memory.'),
    ])!;
    expect(title).toBe('Why is the shop slow?');
    expect(text).not.toContain('I asked: one');
    expect(text).toContain('I asked: two');
    expect(text).toContain('Flui answered: "It is short of memory."');
  });

  it('stays short, and is nothing without a question', () => {
    expect(handoffOfChat([user('x'.repeat(9_000)), flui('y'.repeat(9_000))])!.text.length)
      .withContext('length')
      .toBeLessThan(2_600);
    expect(handoffOfChat([])).toBeNull();
    expect(handoffOfChat([flui('hello')])).toBeNull();
  });
});
