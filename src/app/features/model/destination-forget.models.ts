import { BackupDestination, StorageBackendProvider } from './backup.models';

export type DestinationUseKind =
  | 'schedule'
  | 'cluster-protection'
  | 'workspace'
  | 'backup-running'
  | 'restore-running'
  | 'application-moving';

export interface DestinationUse {
  kind: DestinationUseKind;
  id: string;
  name: string;
  cluster: string | null;
}

export interface DestinationForgetPlan {
  destinationId: string;
  name: string;
  bucket: string;
  pathPrefix: string | null;
  refusal: string | null;
  usedBy: DestinationUse[];
  backups: number;
  platformBackups: number;
  workspaceBackups: number;
  encrypted: { fluiKey: number; ownPassphrase: number; keyFile: number };
  schedulesRemoved: string[];
  ownBackupOn: boolean;
}

/** Storage removed from Flui: connected again, its backups come back. */
export interface KeptDestination {
  id: string;
  name: string;
  provider: StorageBackendProvider;
  endpoint: string;
  region: string;
  bucket: string;
  pathPrefix: string | null;
  backups: number;
  keptAt: string;
}

/** Storage that is the person's own: Flui can leave it, never delete it. */
export function isOwnStorage(destination: BackupDestination): boolean {
  return destination.metadata?.['autoProvisioned'] !== true;
}

const USES: Record<DestinationUseKind, (use: DestinationUse) => string> = {
  schedule: (u) => `Schedule ${u.name}`,
  'cluster-protection': (u) => `Protection of cluster ${u.name}`,
  workspace: (u) => `Backups of Workspace ${u.name}`,
  'backup-running': (u) => `Backup running: ${u.name}`,
  'restore-running': () => 'Restore running',
  'application-moving': (u) => `${u.name}, moving to another cluster`,
};

export function useLabel(use: DestinationUse): string {
  const label = USES[use.kind](use);
  return use.cluster ? `${label} (${use.cluster})` : label;
}

/** What becomes of the backups, and of the password that opens them. */
export function forgetReminders(
  encrypted: DestinationForgetPlan['encrypted'],
  forGood: boolean,
): string[] {
  const { fluiKey, ownPassphrase, keyFile } = encrypted;
  const reminders: string[] = [];
  if (!forGood) {
    reminders.push(
      fluiKey + ownPassphrase > 0
        ? 'Flui keeps their password and finds them again when you connect the same storage.'
        : 'Flui finds them again when you connect the same storage.',
    );
  } else if (fluiKey > 0) {
    reminders.push('Their files stay, but nobody can open them without the password.');
  } else if (ownPassphrase > 0) {
    reminders.push('Their files open only with the passphrase you chose.');
  }
  if (keyFile > 0) {
    reminders.push("Flui's own backups open only with the key you saved for them.");
  }
  return reminders;
}
