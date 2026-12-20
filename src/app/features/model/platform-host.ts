const WILDCARD_DNS = ['nip.io', 'sslip.io'];
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * Whether the dashboard is served on a name someone owns, rather than the
 * default wildcard-DNS address or a development host.
 */
export function isOwnDomainHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || host.includes(':')) return false;
  if (IPV4.test(host) || host.endsWith('.localhost')) return false;
  return !WILDCARD_DNS.some((d) => host === d || host.endsWith(`.${d}`));
}
