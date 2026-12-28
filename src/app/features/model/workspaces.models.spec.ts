import {
  codeIn,
  linksIn,
  newsOf,
  pasteable,
  shownCopy,
  shownRun,
  signInOn,
  stillAsks,
  stateOfWorkspace,
  terminalFor,
} from './workspaces.models';
import { clocksChangeBefore, readSchedule, writeSchedule } from './workspace-schedule';

describe('text on its way into a terminal', () => {
  it('goes in on one line when an end of line would run it', () => {
    expect(pasteable('rm -rf /work\nls\r\n', false)).toBe('rm -rf /work ls');
    expect(pasteable('one\r\ntwo\n', true)).toBe('one\ntwo\n');
  });

  it('never carries a key press, not even the one that ends a pasted text', () => {
    expect(pasteable('a\u001b[201~\u0003b\u009bc\u007f', true)).toBe('a[201~bc');
  });
});

describe('addresses on the screen', () => {
  it('go on into the next line when the edge broke them', () => {
    const lines = ['Open this:', 'https://claude.ai/oauth?a=', '1234&b=2', 'then come back.'];
    expect(linksIn(lines, 26)).toEqual(['https://claude.ai/oauth?a=1234&b=2']);
  });

  it('are only the safe kind, without what follows them, the last one first', () => {
    const lines = [
      '(https://one.example/a).',
      'javascript:alert(1) http://two.example',
      'https://three.example/x,',
    ];
    expect(linksIn(lines, 200)).toEqual(['https://three.example/x', 'https://one.example/a']);
  });
});

describe('a sign-in shown on the screen', () => {
  it('is the page to open and the code it waits for, as Claude Code draws it', () => {
    const lines = [
      " Browser didn't open? Use the URL below to",
      ' sign in (c to copy)',
      '',
      'https://claude.ai/oauth/authorize?z-0000000000',
      '11111-222222222222',
      '',
      ' Paste code here if prompted',
      ' >',
    ];
    expect(signInOn(lines, 46)).toEqual({
      address: 'https://claude.ai/oauth/authorize?z-000000000011111-222222222222',
      host: 'claude.ai',
      wantsCode: true,
      code: null,
    });
  });

  it('is the code to take there, where a program works that way round', () => {
    const page = signInOn(
      ['https://github.com/login/device', 'First copy your one-time code: AB12-CD34'],
      80,
    );
    expect(page).toEqual(jasmine.objectContaining({ code: 'AB12-CD34', wantsCode: false }));
  });

  it('is nothing for any other address', () => {
    expect(signInOn(['https://shop.example/devices/logins.html'], 80)).toBeNull();
    expect(signInOn(['https://shop.example/a'], 80)).toBeNull();
  });

  it('is not seen in what only looks like one', () => {
    const call = ['curl https://x.dev/api/login', 'order 2026-1234, error code 5'];
    expect(signInOn(call, 80)!.code).toBeNull();
    const docs = ['https://x.dev/login/help', 'then paste the error code in the report'];
    expect(signInOn(docs, 80)!.wantsCode).toBeFalse();
  });

  it('is whole when the program draws it away from the edge', () => {
    const lines = ['  https://claude.ai/oauth/a?z=12', '  3456789', '  Paste code here'];
    expect(signInOn(lines, 32)!.address).toBe('https://claude.ai/oauth/a?z=123456789');
  });

  it('is still there while a keyboard leaves only its last lines', () => {
    const page = signInOn(['https://claude.ai/oauth/authorize?z-1', 'Paste code here'], 80)!;
    expect(stillAsks(page, [' Paste code here if prompted', ' >'])).toBeTrue();
    expect(stillAsks(page, ['authorize?z-1', ''])).toBeTrue();
    expect(stillAsks(page, ['Login successful'])).toBeFalse();
  });

  it('takes only a code for a code', () => {
    expect(codeIn(' aB3_x-9#state_1\n')).toBe('aB3_x-9#state_1');
    for (const other of ['', 'https://claude.ai/oauth/authorize?a=b', 'rm -rf /work', 'a\nb']) {
      expect(codeIn(other)).toBeNull();
    }
  });
});

describe('a terminal for each program and folder', () => {
  it('has a name of its own that Flui accepts', () => {
    const names = [
      terminalFor('claude'),
      terminalFor('claude', '/work/shop'),
      terminalFor('claude', '/work/Shop'),
      terminalFor('claude', '/work/a-very-long-folder-name-for-a-repository-1'),
      terminalFor('claude', '/work/a-very-long-folder-name-for-a-repository-2'),
      terminalFor('codex', '/work/été'),
    ];
    expect(names.slice(0, 2)).toEqual(['claude', 'claude-shop']);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z0-9-]{1,30}$/);
  });
});

describe('what a Workspace is doing', () => {
  it('is blocked before anything else', () => {
    expect(stateOfWorkspace({ status: 'stopped', blocked: true }).label).toBe('Blocked');
    expect(stateOfWorkspace({ status: 'starting', blocked: false }).tone).toBe('progress');
  });

  it('is no news when it only went off because nobody used it', () => {
    expect(newsOf({ reason: 'idle', blocked: false })).toBeNull();
    expect(newsOf({ reason: 'no_room', blocked: false })).toBe('Not enough free memory');
  });

  it('never shows a job nobody can vouch for as done', () => {
    expect(shownRun({ status: 'uncertain', reason: 'interrupted' }).tone).toBe('warning');
    expect(shownRun({ status: 'done', reason: null }).tone).toBe('success');
    expect(shownCopy({ status: 'done', broughtBack: 'failed' }).tone).toBe('error');
  });
});

describe('a schedule picked by hand', () => {
  it('reads back as it was written', () => {
    for (const cron of ['30 8 * * *', '30 8 * * 1-5', '5 0 * * 0', '15 * * * *', '*/5 1,2 * * *']) {
      expect(writeSchedule(readSchedule(cron))).toBe(cron);
    }
    expect(readSchedule('30 8 * * 1-5').rhythm).toBe('weekdays');
    expect(readSchedule('0 9 1 * *').rhythm).toBe('custom');
    expect(readSchedule('0 9 * * 7')).toEqual(
      jasmine.objectContaining({ rhythm: 'weekly', day: 0 }),
    );
  });

  it('leaves to the server a day after the clocks change', () => {
    const now = new Date('2027-03-20T12:00:00Z');
    expect(clocksChangeBefore(new Date('2027-03-28T01:00:00Z'), 'Europe/Rome', now)).toBeTrue();
    expect(clocksChangeBefore(new Date('2027-03-27T12:00:00Z'), 'Europe/Rome', now)).toBeFalse();
  });
});
