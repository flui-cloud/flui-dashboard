import { BackupDestination } from './backup.models';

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

/** What to keep, or what is lost, because the backups are encrypted. */
export function keyReminders(encrypted: DestinationForgetPlan['encrypted']): string[] {
  const { fluiKey, ownPassphrase, keyFile } = encrypted;
  const reminders: string[] = [];
  if (ownPassphrase > 0) {
    reminders.push('Keep the passphrase you chose: the files do not open without it.');
  }
  if (keyFile > 0) {
    reminders.push(
      "Keep the key file you saved for Flui's own backups: they do not open without it.",
    );
  }
  if (fluiKey > 0) {
    const which = ownPassphrase + keyFile > 0 ? `${fluiKey} of the backups` : 'The backups';
    reminders.push(
      `${which} are encrypted with a key only Flui has. Their files stay, but cannot be opened afterwards.`,
    );
  }
  return reminders;
}
