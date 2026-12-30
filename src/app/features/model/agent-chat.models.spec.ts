import {
  ChatEvent,
  NO_CHAT,
  blocksOf,
  sayAnswer,
  stateOfChat,
  waitingAsk,
  withEvents,
} from './agent-chat.models';

const after = (...events: ChatEvent[]) => withEvents(NO_CHAT, events);
const kinds = (events: ChatEvent[]) =>
  after(...events).items.map((i) => `${i.kind}:${'text' in i ? i.text : i.id}`);

describe('A conversation with an agent', () => {
  it('is what was kept, whatever is told twice', () => {
    const said: ChatEvent[] = [
      { type: 'hello', agent: 'codex', folder: '/work/shop' },
      { type: 'you', id: 'a', n: 1, text: 'Fix it\nplease' },
      { type: 'text', id: 't', n: 2, text: 'Done.' },
      { type: 'state', state: 'idle' },
      { type: 'ready' },
    ];
    const once = after(...said);
    expect(once.title).toBe('Fix it');
    expect([once.agent, once.folder, once.state, once.n, once.ready]).toEqual([
      'codex',
      '/work/shop',
      'idle',
      2,
      true,
    ]);
    expect(withEvents(once, said).items).toEqual(once.items);
  });

  it('grows a text in its place, and drops one that came to nothing', () => {
    const growing = after(
      { type: 'grow', id: 't', text: 'He' },
      { type: 'grow', id: 't', text: 'llo' },
      { type: 'grow', id: 'u', text: 'x' },
    );
    expect(growing.items.map((i) => 'text' in i && i.text)).toEqual(['Hello', 'x']);
    // A page that comes back is given the whole of it again.
    expect(
      withEvents(growing, [{ type: 'grow', id: 't', text: 'Hello you', whole: true }]).items[0],
    ).toEqual(jasmine.objectContaining({ text: 'Hello you', growing: true }));
    expect(withEvents(growing, [{ type: 'text', id: 'u', text: '' }]).items.length).toBe(1);
  });

  it('moves what waited to where it was taken up', () => {
    const waiting: ChatEvent[] = [
      { type: 'you', id: 'a', n: 1, text: 'one' },
      { type: 'you', id: 'b', n: 2, text: 'two', waits: true },
      { type: 'text', id: 't', n: 3, text: 'first answer' },
    ];
    expect(kinds(waiting)).toEqual(['you:one', 'you:two', 'text:first answer']);
    expect(kinds([...waiting, { type: 'sent', id: 'b', n: 4 }])).toEqual([
      'you:one',
      'text:first answer',
      'you:two',
    ]);
  });

  it('leaves nothing under way once its program is gone', () => {
    const { items } = after(
      { type: 'grow', id: 't', text: 'half' },
      { type: 'step', id: 's', n: 1, kind: 'command', title: 'Run', state: 'running' },
      { type: 'ask', id: 'q', n: 2, title: 'May it?', choices: [] },
      { type: 'you', id: 'b', n: 3, text: 'later', waits: true },
      { type: 'state', state: 'off' },
    );
    expect(items).toEqual([
      jasmine.objectContaining({ growing: false }),
      jasmine.objectContaining({ state: 'failed' }),
      jasmine.objectContaining({ answered: null }),
      jasmine.objectContaining({ at: 'unsent' }),
    ]);
  });

  it('is not done when its last turn went wrong, until the next one', () => {
    const bad = after({ type: 'state', state: 'off', failed: true });
    expect(stateOfChat(bad).label).toBe('Not done');
    const next = withEvents(bad, [{ type: 'state', state: 'working' }]);
    expect(stateOfChat(next).label).toBe('Working');
    const good = withEvents(next, [{ type: 'state', state: 'idle' }]);
    expect(stateOfChat(good).label).toBe('Finished');
    expect(stateOfChat({ state: 'working', failed: true }).label).toBe('Working');
  });

  it('is stopped when its owner stopped it, until the next message', () => {
    const halted = after({ type: 'state', state: 'idle', stopped: true });
    expect(stateOfChat(halted).label).toBe('Stopped');
    const next = withEvents(halted, [{ type: 'state', state: 'working' }]);
    expect(stateOfChat(next).label).toBe('Working');
    expect(stateOfChat({ state: 'off', stopped: true }).label).toBe('Stopped');
    expect(stateOfChat({ state: 'idle', stopped: true, failed: true }).label).toBe('Not done');
  });

  it('keeps two notes apart that were never numbered', () => {
    const { items } = after({ type: 'note', text: 'a' }, { type: 'note', text: 'b' });
    expect(new Set(items.map((i) => i.id)).size).toBe(2);
  });

  it('puts steps together, and asks what waits apart from what was said', () => {
    const { items } = after(
      { type: 'step', id: '1', n: 1, title: 'Read', state: 'done' },
      { type: 'step', id: '2', n: 2, title: 'Edit', state: 'done' },
      { type: 'ask', id: 'q', n: 3, title: 'May it?', choices: [] },
      { type: 'step', id: '3', n: 4, title: 'Run', state: 'running' },
    );
    expect(waitingAsk(items)?.id).toBe('q');
    expect(blocksOf(items).map((b) => (b.kind === 'steps' ? b.steps.length : b.kind))).toEqual([3]);
  });

  it('says what became of a question', () => {
    const choices = [{ id: 'yes', label: 'Allow', kind: 'allow' as const }];
    const questions = [{ id: 'q', text: 'Which?', many: false, other: false, options: [] }];
    const answered = (ask: Partial<ChatEvent>, answer: Partial<ChatEvent>) =>
      sayAnswer(
        after(
          { type: 'ask', id: 'a', n: 1, title: 'x', ...ask },
          { type: 'answered', id: 'a', n: 2, ...answer },
        ).items[0] as never,
      );
    expect(answered({ choices }, { choice: 'yes' })).toBe('Allow');
    expect(answered({ choices }, { choice: null })).toBe('Not answered');
    expect(answered({ questions }, { answers: { q: ['Redis'] } })).toBe('Redis');
    expect(answered({ questions }, {})).toBe('Skipped');
  });
});
