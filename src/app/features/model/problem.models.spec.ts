import { CrashDiagnosis } from './crash-diagnosis.models';
import { Problem, evidenceOf, problemsLink, sayFor, saySpace, wayOut } from './problem.models';

const problem = (over: Partial<Problem>): Problem =>
  ({
    subjectKind: 'application',
    subjectId: 'a1',
    subjectName: 'web',
    clusterId: null,
    place: 'logs',
    ...over,
  }) as Problem;

const diagnosis = (over: Partial<CrashDiagnosis>): CrashDiagnosis =>
  ({
    evidence: {},
    suggestedAction: { type: 'manual', message: 'Look at it.' },
    resolvedAt: null,
    ...over,
  }) as CrashDiagnosis;

describe('a problem', () => {
  it('leads to the place where something can be done', () => {
    expect(wayOut(problem({}))?.link).toBe('/apps/applications/a1/logs');
    const attempts = { subjectKind: 'server', cause: 'server_attempts', place: 'server' } as const;
    expect(wayOut(problem({ ...attempts, subjectName: 'web 1' }), 'c1')?.link).toBe(
      '/logs/sign-ins/c1/web%201',
    );
    expect(wayOut(problem({ ...attempts, cause: 'server_access' }), 'c1')?.link).toBe(
      '/management/security',
    );
    expect(wayOut(problem({ place: 'versions' }))?.link).toBe('/apps/applications/a1/revisions');
    expect(wayOut(problem({ place: 'scaling' }), 'c1')?.link).toBe('/cluster/c1/scaling');
    expect(wayOut(problem({ place: 'scaling' }))).toBeNull();
    const server = { subjectKind: 'server', place: 'server', clusterId: 'c1' } as const;
    expect(wayOut(problem(server))?.link).toBe('/cluster/c1/nodes');
  });

  it('has a page of its own', () => {
    expect(problemsLink(problem({}))).toBe('/apps/applications/a1/problems');
    const server = { subjectKind: 'server', subjectName: 'a/b', clusterId: 'c1' } as const;
    expect(problemsLink(problem(server))).toBe('/monitor/servers/c1/a%2Fb/problems');
    expect(problemsLink(problem({ subjectKind: 'cluster', clusterId: 'c1' }))).toBe(
      '/cluster/c1/problems',
    );
    expect(problemsLink(problem({ subjectKind: 'installation' }))).toBe(
      '/infrastructure/platform-components',
    );
  });

  it('shows the space asked instead of what the scheduler answered', () => {
    const found = evidenceOf(
      diagnosis({
        evidence: {
          asks: { cpuMillicores: 1500, memoryMi: 4096 },
          events: [{ type: 'Warning', reason: 'x', message: '0/1 nodes are available', count: 1 }],
        },
      }),
    );
    expect(found.facts).toEqual([{ label: 'It reserves', value: '1.5 CPU, 4 GB' }]);
    expect(found.message).toBeNull();
  });

  it('keeps the last lines and the variable that is missing', () => {
    const found = evidenceOf(
      diagnosis({
        category: 'crash_loop',
        evidence: {
          logsSnippet:
            Array.from({ length: 30 }, (_, i) => `2026-12-29T18:20:0${i % 10}.12Z line ${i}`).join(
              '\n',
            ) + '\n',
          missingEnvVar: 'DATABASE_URL',
          exitCode: 0,
        },
      }),
    );
    expect(found.lines?.split('\n').length).toBe(12);
    expect(found.lines?.startsWith('line 18\n')).toBeTrue();
    expect(found.lines?.endsWith('\nline 29')).toBeTrue();
    expect(found.facts.map((f) => f.value)).toEqual(['DATABASE_URL', '0']);
    expect(found.query).toEqual({ focusVar: 'DATABASE_URL' });
  });

  it('offers a change only while the problem is open', () => {
    const suggestedAction = { type: 'resources', message: 'Give it 512Mi.' } as const;
    expect(evidenceOf(diagnosis({ suggestedAction })).change).toBe('Give it 512Mi.');
    const over = diagnosis({ suggestedAction, resolvedAt: '2026-12-29T10:00:00Z' });
    expect(evidenceOf(over).change).toBeNull();
    expect(evidenceOf(diagnosis({})).change).toBeNull();
  });

  it('says how long and how much the way a person would', () => {
    const at = Date.parse('2026-12-29T10:00:00Z');
    const after = (minutes: number) => sayFor(at, at + minutes * 60_000);
    expect([after(0.2), after(1), after(59), after(60), after(300), after(4320)]).toEqual([
      'less than a minute',
      '1 minute',
      '59 minutes',
      '1 hour',
      '5 hours',
      '3 days',
    ]);
    expect(saySpace(250, 256)).toBe('250m CPU, 256 MB');
  });
});
