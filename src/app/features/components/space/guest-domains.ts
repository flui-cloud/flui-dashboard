import { StatusTone } from '../../../ui/primitives/status';

/** The fields of `GET /clusters/:id/endpoints` a guest is sent and this page reads. */
export interface GuestEndpoint {
  id: string;
  applicationId: string;
  fqdn: string;
  tlsEnabled: boolean;
  certificateStatus: 'pending' | 'issuing' | 'valid' | 'expired' | 'failed' | string;
  certificateExpiresAt: string | null;
  certificateMessage?: string | null;
}

export interface DomainRow {
  id: string;
  address: string;
  url: string;
  application: string;
  certificate: { tone: StatusTone; label: string };
  expires: string;
  note: string | null;
}

const CERTIFICATE: Record<string, { tone: StatusTone; label: string }> = {
  valid: { tone: 'success', label: 'Valid' },
  pending: { tone: 'progress', label: 'Waiting' },
  issuing: { tone: 'progress', label: 'Issuing' },
  expired: { tone: 'warning', label: 'Expired' },
  failed: { tone: 'error', label: 'Failed' },
};

function day(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** One row per public address of the guest's applications, with its certificate. */
export function domainRows(
  endpoints: readonly GuestEndpoint[],
  apps: ReadonlyArray<{ id: string; name: string }>,
): DomainRow[] {
  const names = new Map(apps.map((a) => [a.id, a.name]));
  return endpoints
    .map((e) => ({
      id: e.id,
      address: e.fqdn,
      url: `${e.tlsEnabled ? 'https' : 'http'}://${e.fqdn}`,
      application: names.get(e.applicationId) ?? '—',
      certificate: e.tlsEnabled
        ? (CERTIFICATE[e.certificateStatus] ?? {
            tone: 'neutral' as StatusTone,
            label: e.certificateStatus,
          })
        : { tone: 'neutral' as StatusTone, label: 'No TLS' },
      expires: e.tlsEnabled ? day(e.certificateExpiresAt) : '—',
      note: e.certificateStatus === 'failed' ? (e.certificateMessage ?? null) : null,
    }))
    .sort((a, b) => a.address.localeCompare(b.address));
}
