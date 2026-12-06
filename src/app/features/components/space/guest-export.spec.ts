import { exportEntry, exportNotes, howBack, originOf } from './guest-export';

describe('guest export', () => {
  it('says where each application comes from', () => {
    expect(
      originOf({
        id: 'a',
        name: 'uptime',
        slug: 'u',
        sourceType: 'helm_chart',
        catalogSlug: 'uptime-kuma',
      }),
    ).toEqual({ kind: 'catalog', slug: 'uptime-kuma' });
    expect(
      originOf({
        id: 'b',
        name: 'notes',
        slug: 'n',
        sourceType: 'git_build',
        sourceConfig: {
          gitUrl: 'https://github.com/ada/notes',
          branch: 'main',
          subPath: 'apps/web',
        },
      }),
    ).toEqual({
      kind: 'repository',
      url: 'https://github.com/ada/notes',
      branch: 'main',
      path: 'apps/web',
    });
    expect(
      originOf({
        id: 'c',
        name: 'img',
        slug: 'i',
        sourceType: 'docker_image',
        imageRef: 'nginx:1.27',
      }),
    ).toEqual({ kind: 'image', image: 'nginx:1.27' });
  });

  it('exports plain values and only the names of secrets', () => {
    const entry = exportEntry(
      { id: 'b', name: 'notes', slug: 'n', sourceType: 'docker_image', imageRef: 'notes:1' },
      {
        data: { PORT: '3000', API_KEY: '****' },
        sensitiveKeys: ['API_KEY'],
        pendingKeys: ['SMTP_PASS'],
      },
    );
    expect(entry.variables).toEqual([['PORT', '3000']]);
    expect(entry.secrets).toEqual(['API_KEY', 'SMTP_PASS']);
    const notes = exportNotes([entry], new Date('2026-12-12T10:00:00Z'));
    expect(notes).toContain('## notes');
    expect(notes).toContain('PORT=3000');
    expect(notes).toContain('Secrets to set again: API_KEY, SMTP_PASS');
    expect(notes).not.toContain('****');
  });

  it('tells how a repository comes back, with its flui.yaml', () => {
    expect(howBack({ kind: 'repository', url: 'https://x/y', branch: 'main', path: null })).toBe(
      'Deploy the repository https://x/y, branch main: its flui.yaml comes with it.',
    );
  });
});
