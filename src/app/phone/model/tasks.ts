import { WorkspaceChatDto } from '../../core/api/model/workspaceChatDto';
import { WorkspaceDto } from '../../core/api/model/workspaceDto';
import { WorkspaceTerminalDto } from '../../core/api/model/workspaceTerminalDto';
import { AGENTS, agentCalled, stateOfChat } from '../../features/model/agent-chat.models';
import { lastPart, stateOfWorkspace } from '../../features/model/workspaces.models';
import { spoken } from './words';

/** The last conversations; the others are on the page of the Workspace. */
const CHATS = 8;

export interface Task {
  readonly key: string;
  readonly title: string;
  readonly note: string;
  readonly state: string;
  /** It went quiet: most likely it waits for whoever started it. */
  readonly yours: boolean;
  readonly moving: boolean;
  readonly workspace: string;
  /** Where it goes on: a terminal of the Workspace, or a conversation. */
  readonly terminal?: string;
  readonly chat?: string;
}

/** A terminal is called after the program and the folder it was opened in. */
export function programOf(terminal: string): { program: string | null; rest: string } {
  const [first, ...rest] = terminal.split('-');
  const agent = agentCalled(first);
  const program = agent && AGENTS[agent];
  return { program, rest: program ? rest.join('-') : terminal };
}

function sayState(state: WorkspaceTerminalDto['state'], agent: boolean): string {
  if (state === 'waiting') return 'Your turn';
  if (state === 'working') return 'Working';
  if (state === 'idle' && agent) return 'Finished';
  return agent ? 'Open' : 'Ready';
}

const taskOf =
  (workspace: WorkspaceDto) =>
  ({ id, title, label, folder, state, failed, stopped }: WorkspaceChatDto): Task => ({
    workspace: workspace.id,
    key: `${workspace.id}/chats/${id}`,
    title: title || label,
    note: `${label}, ${folder === '/work' ? workspace.name : lastPart(folder)}`,
    state: stateOfChat({ state, failed, stopped }).label,
    yours: state === 'asking',
    moving: state === 'working',
    chat: id,
  });

/** What waits for the person comes first. */
export function tasksOf(
  workspaces: readonly WorkspaceDto[],
  chats: ReadonlyMap<string, readonly WorkspaceChatDto[]> = new Map(),
): Task[] {
  const tasks = workspaces.flatMap((workspace): Task[] => {
    const state = stateOfWorkspace(workspace);
    const base = { workspace: workspace.id, moving: state.tone === 'progress' };
    const on = workspace.status === 'running';
    const talks = on ? (chats.get(workspace.id) ?? []).slice(0, CHATS).map(taskOf(workspace)) : [];
    if (talks.length && !workspace.terminals.length) return talks;
    if (!on || !workspace.terminals.length) {
      return [
        {
          ...base,
          key: workspace.id,
          title: workspace.name,
          note: workspace.projects.map((p) => p.name).join(', ') || 'Workspace',
          state: workspace.status === 'running' ? 'Ready' : state.label,
          yours: false,
          terminal: 'main',
        },
      ];
    }
    const terminals = workspace.terminals.map(({ name, state: at }): Task => {
      const { program, rest } = programOf(name);
      return {
        ...base,
        key: `${workspace.id}/${name}`,
        title: spoken(rest) || program || workspace.name,
        note: program ? `${program}, ${workspace.name}` : workspace.name,
        state: sayState(at, !!program),
        yours: at === 'waiting',
        terminal: name,
      };
    });
    return [...talks, ...terminals];
  });
  return tasks.sort((a, b) => Number(b.yours) - Number(a.yours));
}
