import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { LogsService } from '../../core/api/api/logs.service';
import { SignInsDto } from '../../core/api/model/signInsDto';
import { SignIns } from './sign-ins';

const seen = (more: Partial<SignInsDto> = {}): SignInsDto => ({
  server: { kind: 'server', id: 'n1', name: 'worker-1', clusterId: 'c1' },
  from: '2026-12-30T10:00:00Z',
  to: '2026-12-30T11:00:00Z',
  refused: 0,
  refusedThenIn: false,
  addresses: [],
  names: [],
  accepted: [],
  daysWithRefusals: 0,
  partial: false,
  ...more,
});
const signIn = (user: string, withCertificate: boolean) => ({
  user,
  address: '203.0.113.7',
  withCertificate,
  times: 1,
  lastAt: '2026-12-30T10:30:00Z',
});

describe('SignIns', () => {
  let api: jasmine.Spy;
  let page: SignIns;

  const read = async (answer: SignInsDto) => {
    api.and.returnValue(of(answer));
    page.open(convertToParamMap({ cluster: 'c1', server: 'worker-1' }), convertToParamMap({}));
    await Promise.resolve();
    await Promise.resolve();
    return page.verdict()!;
  };

  beforeEach(() => {
    api = jasmine.createSpy('whoSignedIn');
    TestBed.configureTestingModule({
      providers: [SignIns, { provide: LogsService, useValue: { logsControllerWhoSignedIn: api } }],
    });
    page = TestBed.inject(SignIns);
  });

  it('says that nobody got in, and how many tried', async () => {
    const said = await read(seen({ refused: 1_559 }));
    expect(said).toEqual({
      tone: 'good',
      title: 'Nobody got in',
      text: '1,559 attempts failed in the last 24 hours.',
    });
    expect(api.calls.mostRecent().args.slice(0, 2)).toEqual(['worker-1', 'c1']);
  });

  it('does not count Flui as somebody, and does not hide that it was there', async () => {
    const said = await read(seen({ refused: 3, accepted: [signIn('flui', true)] }));
    expect(said.title).toBe('Nobody but Flui got in');
    expect(said.tone).toBe('good');
  });

  it('asks to check a person who got in', async () => {
    const said = await read(seen({ accepted: [signIn('root', false)] }));
    expect(said.tone).toBe('warn');
    expect(said.title).toBe('Somebody got in once');
  });

  it('puts first who failed and then got in', async () => {
    const said = await read(
      seen({ refused: 40, refusedThenIn: true, accepted: [signIn('root', false)] }),
    );
    expect(said.tone).toBe('bad');
  });

  it('says the numbers are lower than the real ones when it did not read all', async () => {
    expect((await read(seen({ refused: 5_000, partial: true }))).text).toContain(
      '5,000 attempts or more failed',
    );
  });

  it('tells who may not look from an answer that did not come', async () => {
    const fails = async (status: number) => {
      api.and.returnValue(throwError(() => new HttpErrorResponse({ status })));
      await page.load();
      return page.state();
    };
    await read(seen());
    expect(await fails(403)).toBe('refused');
    expect(await fails(502)).toBe('failed');
    expect(await fails(400)).toBe('old');
  });

  it('does not tell the numbers of one day as those of a week', async () => {
    await read(seen({ refused: 3 }));
    page.look('7d');
    expect(page.verdict()).toBeNull();
    expect(page.state()).toBe('coming');
  });

  it('leads to every line when somebody got in, which is not a warning', async () => {
    await read(seen({ refused: 3 }));
    expect(page.lines()!.level).toBe('warning');
    await read(seen({ refused: 3, accepted: [signIn('root', false)] }));
    expect(page.lines()!.level).toBeUndefined();
  });
});
