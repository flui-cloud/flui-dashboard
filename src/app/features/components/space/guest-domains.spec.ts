import { domainRows } from './guest-domains';

describe('guest domains', () => {
  it('lists each address with its application and certificate', () => {
    const rows = domainRows(
      [
        {
          id: 'e2',
          applicationId: 'b',
          fqdn: 'uptime.example.test',
          tlsEnabled: true,
          certificateStatus: 'issuing',
          certificateExpiresAt: null,
        },
        {
          id: 'e1',
          applicationId: 'a',
          fqdn: 'notes.example.test',
          tlsEnabled: true,
          certificateStatus: 'valid',
          certificateExpiresAt: '2027-03-04T10:00:00Z',
        },
      ],
      [
        { id: 'a', name: 'notes' },
        { id: 'b', name: 'uptime' },
      ],
    );
    expect(rows.map((r) => [r.address, r.application, r.certificate.label, r.expires])).toEqual([
      ['notes.example.test', 'notes', 'Valid', '4 Mar 2027'],
      ['uptime.example.test', 'uptime', 'Issuing', '—'],
    ]);
    expect(rows[0].url).toBe('https://notes.example.test');
  });
});
