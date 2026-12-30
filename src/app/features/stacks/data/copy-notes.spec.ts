import { CopyNoteCode } from '../../../core/api/model/copyNoteCode';
import { copyNotes, dataNotes, stopNotes } from './copy-notes';
import type { NotesShown } from './notes';
import {
  testChoice,
  testClonePlan,
  testInstancePlan,
  testNoted,
  testRealPlan,
  testStop,
} from '../testing/copy-fixture';

const HERE = { permanent: false, reachesOriginal: false, stops: false, there: false };
const lines = ({ inView, toDo }: NotesShown): string[] => [...inView, ...toDo].map((n) => n.title);
const codes = ({ inView }: NotesShown): string[] => inView.map((n) => n.code);
const [web] = testClonePlan().creates;

describe('the notes of a copy', () => {
  it('say what is open to the internet, and which part of it', () => {
    const plan = testClonePlan({
      creates: [
        { ...web, name: 'web', opensToInternet: true },
        { ...web, name: 'db' },
      ],
      ...testNoted(['public_address', 'Reachable from the internet: "web".']),
    });
    expect(copyNotes(plan).inView).toEqual([
      {
        code: 'public_address',
        title: 'Will be open to the internet: web',
        says: ['Reachable from the internet: "web".'],
      },
    ]);
    const nameless = testClonePlan(testNoted(['public_address', 'Reachable.']));
    expect(lines(copyNotes(nameless))).toEqual(['Will be open to the internet']);
  });

  it('say that the two can reach each other, once, with or without a code', () => {
    const line = 'The copy and the original can reach each other';
    const told = testNoted(['can_reach_original', 'Nothing separates them.']);
    expect(lines(copyNotes(testClonePlan({ reachesOriginal: true, ...told })))).toEqual([line]);
    const older = testClonePlan({ reachesOriginal: true, notes: ['Nothing separates them.'] });
    delete (older as Partial<typeof older>).noted;
    expect(lines(copyNotes(older))).toEqual([line]);
    expect(copyNotes(older).unread).toEqual(['Nothing separates them.']);
  });

  it('say who uses what the stack shares', () => {
    const open = testInstancePlan({
      signIn: false,
      usedByAnybody: ['"mail" of the original'],
      ...testNoted(['used_by_anybody', 'Anybody uses it.']),
    });
    expect(lines(copyNotes(open))).toEqual([
      'Anybody with its address can open it without signing in, and use "mail" of the original through it',
    ]);
    const signed = testInstancePlan(testNoted(['used_by_who_signs_in', 'Whoever signs in.']));
    expect(lines(copyNotes(signed))).toEqual(['Whoever opens it uses what the stack shares']);
  });

  it('say that it gets keys of the original, unless its network already does', () => {
    const told = testNoted(['keys_of_original', 'It is given keys.']);
    const { network } = testInstancePlan();
    const closed = { ...network, closedBecause: 'key' as const };
    expect(lines(copyNotes(testInstancePlan(told)))).toEqual(['It gets keys of the original']);
    const said = copyNotes(testInstancePlan({ ...told, network: closed }));
    expect(lines(said)).toEqual([]);
    expect(said.closed).toEqual(['It is given keys.']);
    const withData = {
      ...testInstancePlan({ ...told, network: closed }),
      realData: testRealPlan(),
    };
    expect(lines(copyNotes(withData))).toEqual(['It gets keys of the original']);
  });

  it('say nothing of what the stack shares while real data keeps it from there', () => {
    const plan = testInstancePlan(testNoted(['used_by_who_signs_in', 'Whoever signs in.']));
    const cutOff = copyNotes({ ...plan, realData: testRealPlan() });
    expect(lines(cutOff)).toEqual([]);
    expect(cutOff.closed).toEqual(['Whoever signs in.']);
  });

  it('ask to set up backups of what is to stay, and of nothing temporary', () => {
    const told = testNoted(['no_backups', 'Not copied.']);
    expect(lines(copyNotes(testClonePlan(told)))).toEqual([
      'It has no backups until you set them up',
    ]);
    const temporary = copyNotes(testInstancePlan(told));
    expect(lines(temporary)).toEqual([]);
    expect(temporary.closed).toEqual(['Not copied.']);
  });

  it('put what is left to do apart from what is at risk', () => {
    const { inView, toDo } = copyNotes(
      testClonePlan(
        testNoted(
          ['init_steps_not_run', 'Not run.'],
          ['image_must_be_public', 'Public.'],
          ['image_by_name', 'By name.'],
        ),
      ),
    );
    expect(inView).toEqual([]);
    expect(toDo.map(({ code }) => code)).toEqual([
      'init_steps_not_run',
      'image_must_be_public',
      'image_by_name',
    ]);
  });
});

describe('the notes of the data of the original', () => {
  it('have every danger in view, the gravest first', () => {
    const dangers = [
      'empty_backup',
      'data_may_be_unreadable',
      'oldest_backup_may_go',
      'signs_in_to_original',
      'accounts_of_original',
      'keys_of_original',
      'secrets_in_copy',
      'passwords_may_remain',
      'databases_reachable',
      'way_out_despite_rule',
      'original_slowed',
      'not_one_moment',
      'may_add_server',
    ] as const;
    const told = testNoted(
      ...[...dangers].reverse().map((code): [typeof code, string] => [code, code]),
    );
    const shown = dataNotes(testRealPlan(told), HERE);
    expect(codes(shown)).toEqual([...dangers]);
    expect(shown.closed).toEqual([]);
  });

  it('say of a permanent copy that its files may have it refused, once for all of them', () => {
    const plan = testRealPlan(
      testNoted(
        ['files_may_lead_back', '"web" may be refused.'],
        ['files_may_lead_back', '"api" may be refused.'],
        ['copy_may_stop', 'It may end.'],
      ),
    );
    const { toDo } = dataNotes(plan, { ...HERE, permanent: true });
    expect(toDo).toEqual([
      {
        code: 'files_may_lead_back',
        title: 'It is refused if its files hold an address or password of the original',
        says: ['"web" may be refused.', '"api" may be refused.'],
      },
      {
        code: 'copy_may_stop',
        title: 'It may stop halfway and keep nothing: ask for it again then',
        says: ['It may end.'],
      },
    ]);
  });

  it('lose none, whatever it is about', () => {
    for (const code of Object.values(CopyNoteCode)) {
      const { inView, toDo, closed } = dataNotes(testRealPlan(testNoted([code, code])), HERE);
      expect(inView.length + toDo.length + closed.length)
        .withContext(code)
        .toBe(1);
    }
  });

  it('are known by their code, all of them', () => {
    for (const code of Object.values(CopyNoteCode)) {
      const told = testNoted([code, `${code}.`]);
      const all = [
        dataNotes(testRealPlan(told), HERE),
        copyNotes(testClonePlan(told)),
        stopNotes(testStop(told)),
      ];
      expect(all.some((shown) => !lines(shown).includes(`${code}.`)))
        .withContext(code)
        .toBeTrue();
    }
  });

  for (const [confirm, code] of [
    ['messages', 'work_done_again'],
    ['secrets', 'secrets_in_copy'],
    ['approximate', 'not_one_moment'],
  ] as const) {
    it(`do not repeat ${code} of what somebody has to agree to, and tell it of any other`, () => {
      const choices = [testChoice({ confirm }), testChoice({ component: 'search' })];
      const shown = (...messages: string[]) =>
        dataNotes(
          testRealPlan({
            choices,
            ...testNoted(...messages.map((m): [typeof code, string] => [code, m])),
          }),
          HERE,
        );
      expect(codes(shown('"db": one.'))).toEqual([]);
      expect(shown('"db": one.').closed).toEqual(['"db": one.']);
      const both = shown('"db": one.', '"search": of another.');
      expect(both.inView.map(({ code: of, says }) => [of, says])).toEqual([
        [code, ['"search": of another.']],
      ]);
      expect(both.closed).toEqual(['"db": one.']);
      expect(codes(shown('"db" and "search" do not match.'))).toEqual([code]);
      expect(codes(shown('It names nothing.'))).toEqual([code]);
    });
  }

  it('do not repeat a key that was chosen, and tell of one it keeps all the same', () => {
    const key = { component: 'api', name: 'KEY', known: true, use: 'original' as const };
    const shown = (message: string, dataKeys = [key]) =>
      codes(
        dataNotes(testRealPlan({ dataKeys, ...testNoted(['keys_of_original', message]) }), HERE),
      );
    expect(shown('It is given the KEY of "api".')).toEqual([]);
    expect(shown('It is given the KEY of "api".', [])).toEqual(['keys_of_original']);
    expect(shown('It keeps the OLD_KEY of "api".')).toEqual(['keys_of_original']);
    expect(shown('It keeps the KEY of "worker".')).toEqual(['keys_of_original']);
  });

  it('with the original stopped, say what is not of one moment only of what comes from a backup', () => {
    const choices = [testChoice({ component: 'files' }), testChoice({ from: 'backup' })];
    const shown = (message: string, stops: boolean) =>
      codes(
        dataNotes(testRealPlan({ choices, ...testNoted(['not_one_moment', message]) }), {
          ...HERE,
          stops,
        }),
      );
    expect(shown('"files": read one after the other.', false)).toEqual(['not_one_moment']);
    expect(shown('"files": read one after the other.', true)).toEqual([]);
    expect(shown('"db" is as it was, "files" is as it is now.', true)).toEqual(['not_one_moment']);
  });

  it('say what it shares only where no row does', () => {
    const plan = testRealPlan(testNoted(['shares_with_original', 'Together.']));
    expect(codes(dataNotes(plan, HERE))).toEqual([]);
    expect(dataNotes(plan, HERE).closed).toEqual(['Together.']);
    expect(lines(dataNotes(plan, { ...HERE, there: true }))).toEqual([
      'Once it runs, it uses what the stack shares with the original',
    ]);
  });

  it('say of a permanent copy what it can do outside, also with no code', () => {
    const place = { ...HERE, permanent: true, reachesOriginal: true };
    const older = testRealPlan();
    delete (older as Partial<typeof older>).noted;
    expect(lines(dataNotes(older, place))).toEqual([
      'The copy and the original can reach each other',
      'It can send email and take payments with this data',
    ]);
    const both = testRealPlan(
      testNoted(['work_done_again', 'Again.'], ['acts_outside', 'Email.'], ['acts_outside', 'X.']),
    );
    expect(dataNotes(both, { ...place, reachesOriginal: false }).inView).toEqual([
      {
        code: 'acts_outside',
        title: 'It can send email, take payments and repeat work that waits',
        says: ['Email.', 'X.', 'Again.'],
      },
    ]);
  });

  it('say how many steps will not run', () => {
    const steps = (count: number) =>
      lines(
        dataNotes(
          testRealPlan(
            testNoted(
              ...Array.from({ length: count }, (): ['steps_skipped', string] => [
                'steps_skipped',
                'x',
              ]),
            ),
          ),
          HERE,
        ),
      );
    expect(steps(1)).toEqual(['1 step of flui.yaml will not run']);
    expect(steps(2)).toEqual(['2 steps of flui.yaml will not run']);
  });
});
