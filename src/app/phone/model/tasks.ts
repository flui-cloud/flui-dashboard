import { WorkspaceDto } from '../../core/api/model/workspaceDto';
import { WorkspaceTerminalDto } from '../../core/api/model/workspaceTerminalDto';
import { stateOfWorkspace } from '../../features/model/workspaces.models';
import { spoken } from './words';

const PROGRAMS: Record<string, string> = {
  claude: 'Claude Code',
  codex: 'Codex',
  opencode: 'OpenCode',
  pi: 'Pi',
  vibe: 'Mistral Vibe',
};

export interface Task {
  readonly key: string;
  readonly title: string;
  readonly note: string;
  readonly state: string;
  /** It went quiet: most likely it waits for whoever started it. */
  readonly yours: boolean;
  readonly moving: boolean;
  readonly workspace: string;
  readonly terminal: string;
}

/** A terminal is called after the program and the folder it was opened in. */
export function programOf(terminal: string): { program: string | null; rest: string } {
  const [first, ...rest] = terminal.split('-');
  const program = PROGRAMS[first] ?? null;
  return { program, rest: program ? rest.join('-') : terminal };
}

function sayState(state: WorkspaceTerminalDto['state'], agent: boolean): string {
  if (state === 'waiting') return 'Your turn';
  if (state === 'working') return 'Working';
  if (state === 'idle' && agent) return 'Finished';
  return agent ? 'Open' : 'Ready';
}

/** What waits for the person comes first. */
export function tasksOf(workspaces: readonly WorkspaceDto[]): Task[] {
  const tasks = workspaces.flatMap((workspace): Task[] => {
    const state = stateOfWorkspace(workspace);
    const base = { workspace: workspace.id, moving: state.tone === 'progress' };
    if (workspace.status !== 'running' || !workspace.terminals.length) {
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
    return workspace.terminals.map(({ name, state: at }) => {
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
  });
  return tasks.sort((a, b) => Number(b.yours) - Number(a.yours));
}
