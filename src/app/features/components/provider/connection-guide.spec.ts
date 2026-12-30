import { describes, doubtAbout, foundIn, partsOf } from './connection-guide';

describe('the guide of a provider', () => {
  const check = {
    pattern: '^[0-9]{4}$',
    example: '1234',
    mistakes: [{ pattern: '^x', says: 'This is the other one.' }],
  };

  it('says what looks wrong in a value, and nothing when it cannot tell', () => {
    expect(doubtAbout('1234', check)).toBe('');
    expect(doubtAbout('', check)).toBe('');
    expect(doubtAbout('x1', check)).toBe('This is the other one.');
    expect(doubtAbout('12', check)).toContain('It should look like 1234');
    expect(doubtAbout('12', { pattern: check.pattern })).toBe('This does not look right.');
    expect(doubtAbout('anything', { mistakes: check.mistakes })).toBe('');
    expect(doubtAbout('anything')).toBe('');
  });

  it('takes the values out of what the command printed', () => {
    const command = { does: 'd', run: 'r', finds: { id: '"id": "([^"]+)"', key: 'key: (\\S+)' } };
    expect(foundIn('{"id": "7c1e"}\nkey: s3', command)).toEqual({ id: '7c1e', key: 's3' });
    expect(foundIn('{"id": "7c1e"}', command)).toEqual({ id: '7c1e' });
  });

  it('finds them again where the terminal broke the lines', () => {
    const finds = { id: '"id":"([0-9a-f]{8})"', key: '(\\{"key"[^{}]*\\})' };
    const printed = '{"id":"7c1e\n0f52"}\n{"key":"ab\ncd"}';
    expect(foundIn(printed, { does: 'd', run: 'r', finds })).toEqual({
      id: '7c1e0f52',
      key: '{"key":"abcd"}',
    });
  });

  it('sets the labels to look for apart from the sentence', () => {
    expect(partsOf('Press **New**, then **Add**.')).toEqual([
      { text: 'Press ', bold: false },
      { text: 'New', bold: true },
      { text: ', then ', bold: false },
      { text: 'Add', bold: true },
      { text: '.', bold: false },
    ]);
  });

  it('describes its drawing to who cannot see it', () => {
    const rows = [
      { name: 'Client ID', mark: 'copy' as const },
      { name: 'Object ID', mark: 'not' as const },
      { name: 'Name', value: 'flui' },
    ];
    expect(describes({ where: 'Overview', rows })).toBe(
      'Overview. Look for Client ID, not Object ID.',
    );
  });
});
