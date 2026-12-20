import { isOwnDomainHost } from './platform-host';

describe('isOwnDomainHost', () => {
  it('is true for a name someone owns', () => {
    expect(isOwnDomainHost('dashboard.example.com')).toBeTrue();
  });

  it('is false for the default addresses and development hosts', () => {
    expect(isOwnDomainHost('app.k7x2.203-0-113-10.nip.io')).toBeFalse();
    expect(isOwnDomainHost('app.203.0.113.10.sslip.io')).toBeFalse();
    expect(isOwnDomainHost('localhost')).toBeFalse();
    expect(isOwnDomainHost('203.0.113.10')).toBeFalse();
    expect(isOwnDomainHost('::1')).toBeFalse();
  });
});
