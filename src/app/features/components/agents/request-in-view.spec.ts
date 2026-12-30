import { AgentProposal, DeclaredRisk } from '../../model/agent-cycle.models';
import { requestInView, rowsOf } from './request-in-view';

const COPY = 'POST /projects/:projectId/stacks/:stackId/clone/from-production';
const REMOVE = 'DELETE /projects/:projectId/stack-instances/:instanceId';
const WORDS = 'A first sentence. The danger, said far below.';
const HOW = 'copying the data of "db", with "cache" empty';

const risk = (message: string): DeclaredRisk => ({ code: 'c', message, level: 'risk' });
const RISKS = [
  risk('Names and addresses are copied as they are.'),
  { code: 'n', message: 'It uses room on the cluster.', level: 'note' } as const,
];
const CHOSEN = { 'databases.db': 'copied as it is now', 'databases.cache': 'starts empty' };
const HERE = { project: 'Shop', cluster: 'main', sameAsOriginal: true };

const values = (sent: Record<string, string>) =>
  Object.entries(sent).map(([name, value]) => ({ name, value }));
const chosen = (sent: Record<string, string>) =>
  values(sent).map((value) => ({ ...value, choice: true }));
const view = (over: Partial<AgentProposal> = {}) =>
  requestInView({
    sentence: `copy stack shop — ${HOW}`,
    clause: HOW,
    action: COPY,
    consequence: WORDS,
    risks: RISKS,
    destination: HERE,
    parameters: chosen(CHOSEN),
    ...over,
  });
const says = (over?: Partial<AgentProposal>) => view(over).lines.map((l) => l.says);

describe('a request before the answer', () => {
  it('shows what Flui declares, as it is and in its order, with its words behind', () => {
    const shown = view();
    expect(shown.lines).toEqual([
      { says: RISKS[0].message, risk: true },
      { says: RISKS[1].message, risk: false },
    ]);
    expect(shown.more).toContain(WORDS);
  });

  it('keeps the sentence and the consequence whole when nothing is declared', () => {
    for (const risks of [undefined, null, []]) {
      const shown = view({ risks });
      expect(shown.how).toBe(`C${HOW.slice(1)}`);
      expect(shown.lines).toEqual([{ says: WORDS, risk: false }]);
      expect(shown.more).toBeNull();
    }
  });

  it('reads no risk in the values, which are of who asks', () => {
    const attempts = [
      [...values({ withoutAnonymization: 'false' }), ...values({ withoutAnonymization: 'true' })],
      values({ 'note.withoutAnonymization': 'false', 'note.lastBackup': 'true' }),
      [...values(Object.fromEntries(Array.from({ length: 23 }, (_, i) => [`x${i}`, '1'])))],
      values({ stopOriginal: 'none', dataKeys: 'empty', signIn: 'true' }),
    ];
    for (const parameters of attempts) {
      expect(says({ parameters })).toEqual(RISKS.map((r) => r.message));
      expect(says({ parameters, action: REMOVE })).toEqual(RISKS.map((r) => r.message));
      expect(says({ parameters, action: REMOVE, risks: undefined })).toEqual([WORDS]);
    }
  });

  it('lists what was chosen for each component, in place of the clause that says it', () => {
    const shown = view({ parameters: chosen({ ...CHOSEN, 'dataKeys.web.APP_KEY': 'a new key' }) });
    expect(shown.choices).toEqual([
      { of: 'db', says: 'copied as it is now' },
      { of: 'cache', says: 'starts empty' },
      { of: 'web APP_KEY', says: 'a new key' },
    ]);
    expect(shown.how).toBeNull();
    expect(shown.more).toBe(`C${HOW.slice(1)}. ${WORDS}`);
  });

  it('brings the whole clause back when the list may not be the one agreed to', () => {
    const doubtful: Record<string, AgentProposal['parameters']> = {
      cut: chosen({ ...CHOSEN, databases: '3 more, not shown here' }),
      'cut keys': [...chosen(CHOSEN), ...values({ dataKeys: '3 more, not shown here' })],
      'cut values': [...values({ more: '4 more, not shown here' }), ...chosen(CHOSEN)],
      'cut value': chosen({ ...CHOSEN, 'databases.db': 'copied… (12 more characters)' }),
      unnamed: chosen({ ...CHOSEN, 'databases.item 3': 'starts empty' }),
      unknown: chosen({ ...CHOSEN, 'databases.db': 'no choice Flui knows' }),
      none: values(CHOSEN),
    };
    for (const [why, parameters] of Object.entries(doubtful))
      expect(view({ parameters }).how).withContext(why).toContain('Copying the data');
    expect(view({ parameters: doubtful['cut'] }).choices.at(-1)).toEqual({
      of: 'databases',
      says: '3 more, not shown here',
    });
    expect(view({ destination: undefined }).how)
      .withContext('no place')
      .toContain('Copying');
  });

  it('takes for a choice only what Flui marks as one, whatever its name', () => {
    const parameters = [...values({ 'databases.vault': 'starts empty' }), ...chosen(CHOSEN)];
    const shown = view({ parameters });
    expect(shown.choices.map((c) => c.of)).toEqual(['db', 'cache']);
    expect(shown.how).toBeNull();
  });

  it('says where it goes once', () => {
    const away = { project: 'Trials', cluster: 'second', sameAsOriginal: false };
    expect(rowsOf(view({ destination: away, parameters: [] }))).toEqual([
      { of: 'Goes to', says: 'Trials, second, not where the original is' },
    ]);
    const risks = [{ ...risk('It goes to project Trials.'), code: 'goes_elsewhere' }];
    expect(rowsOf(view({ destination: away, parameters: [], risks }))).toEqual([]);
  });

  describe('a place its first line names', () => {
    const away = { project: 'Trials "x"', cluster: 'second', sameAsOriginal: false };
    const there = 'in project "Trials \\"x\\"", on cluster "second", not the one of the original';
    const risks = [{ ...risk('It goes to another project.'), code: 'goes_elsewhere' }];
    const how = (clause: string, over: Partial<AgentProposal> = {}) =>
      view({
        sentence: `copy stack shop — ${clause}`,
        clause,
        destination: away,
        parameters: values({ name: 'shop-2' }),
        risks,
        ...over,
      }).how;

    it('is not in the words beside the action too', () => {
      expect(how(`called "shop-2", ${there}`)).toBe('Called "shop-2"');
      expect(how(`called "shop-2", ${there}, ${HOW}`)).toBe(`Called "shop-2", ${HOW}`);
      expect(how(`${there}, ${HOW}`)).toBe(`C${HOW.slice(1)}`);
      expect(how(there)).toBeNull();
    });

    it('stays there when no line names it, or the words are kept whole', () => {
      const whole = `Called "shop-2", ${there}, ${HOW}`;
      const clause = `c${whole.slice(1)}`;
      expect(how(clause, { risks: RISKS })).toBe(whole);
      for (const parameters of [
        chosen({ 'databases.db': 'no choice Flui knows' }),
        values({ more: '4 more, not shown here' }),
      ])
        expect(how(clause, { parameters })).toBe(whole);
    });

    it('stays there when it is not said as Flui says it', () => {
      const other = 'called "in project \\"Trials\\"", in project "Trials", on cluster "second"';
      expect(how(other)).toBe(`C${other.slice(1)}`);
      expect(how(`${there} at all`)).toBe(`I${there.slice(1)} at all`);
    });
  });

  it('says where it goes, and where from only when it is another place', () => {
    const target = {
      type: 'stack',
      id: 's1',
      name: 'shop',
      projectName: 'Shop',
      clusterName: 'main',
    };
    expect(view({ target }).place).toEqual(
      jasmine.objectContaining({ to: 'Shop, main', from: null }),
    );
    const away = { project: 'Trials', cluster: 'second', sameAsOriginal: false };
    expect(view({ target, destination: away }).place).toEqual(
      jasmine.objectContaining({ to: 'Trials, second', from: 'Shop, main' }),
    );
    expect(view({ destination: away }).place).toEqual(
      jasmine.objectContaining({ to: 'Trials, second', from: null }),
    );
    expect(view({ destination: undefined }).place).toBeNull();
  });
});
