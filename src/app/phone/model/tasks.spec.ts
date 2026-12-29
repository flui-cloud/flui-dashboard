import { WorkspaceChatDto } from '../../core/api/model/workspaceChatDto';
import { WorkspaceDto } from '../../core/api/model/workspaceDto';
import { WorkspaceTerminalDto } from '../../core/api/model/workspaceTerminalDto';
import { programOf, tasksOf } from './tasks';

const workspace = (over: Partial<WorkspaceDto> = {}): WorkspaceDto =>
  ({
    id: 'w1',
    name: 'Lab one',
    status: 'running',
    projects: [{ id: 'p1', name: 'Shop' }],
    running: [],
    terminals: [],
    ...over,
  }) as unknown as WorkspaceDto;

const terminal = (name: string, state?: WorkspaceTerminalDto['state']): WorkspaceTerminalDto => ({
  name,
  attached: false,
  state,
});

describe('the tasks of the agents', () => {
  it('names a terminal after the program and what it was opened on', () => {
    expect(programOf('claude-coupons-at-checkout')).toEqual({
      program: 'Claude Code',
      rest: 'coupons-at-checkout',
    });
    expect(programOf('shell-2')).toEqual({ program: null, rest: 'shell-2' });
  });

  it('puts first what waits for the person, and says how each one is', () => {
    const tasks = tasksOf([
      workspace({
        terminals: [
          terminal('codex-invoice-export', 'working'),
          terminal('vibe-docs', 'idle'),
          terminal('claude-coupons', 'waiting'),
          terminal('main'),
          terminal('pi-notes'),
        ],
      }),
    ]);
    expect(tasks.map((t) => `${t.title}: ${t.state}`)).toEqual([
      'Coupons: Your turn',
      'Invoice export: Working',
      'Docs: Finished',
      'Main: Ready',
      'Notes: Open',
    ]);
    expect(tasks[0].note).toBe('Claude Code, Lab one');
  });

  it('shows a Workspace that is off as itself, whatever it had open', () => {
    const [task] = tasksOf([
      workspace({ status: 'stopped', terminals: [terminal('claude-coupons', 'waiting')] }),
    ]);
    expect([task.title, task.note, task.state, task.yours]).toEqual([
      'Lab one',
      'Shop',
      'Off',
      false,
    ]);
  });

  it('shows conversations beside terminals, and one that asks before all', () => {
    const chat = (id: string, state: string, title: string | null, failed = false) =>
      ({
        id,
        state,
        failed,
        title,
        label: 'Codex',
        folder: '/work/shop',
      }) as unknown as WorkspaceChatDto;
    const tasks = tasksOf(
      [workspace({ terminals: [terminal('main')] })],
      new Map([['w1', [chat('a', 'idle', null, true), chat('b', 'asking', 'Fix it')]]]),
    );
    expect(tasks.map((t) => `${t.title}: ${t.state}, ${t.note}`)).toEqual([
      'Fix it: Your turn, Codex, shop',
      'Codex: Not done, Codex, shop',
      'Main: Ready, Lab one',
    ]);
    expect([tasks[0].chat, tasks[2].terminal]).toEqual(['b', 'main']);
  });
});
