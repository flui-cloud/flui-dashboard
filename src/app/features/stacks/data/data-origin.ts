import type { ChosenDataDto } from '../../../core/api/model/chosenDataDto';
import type { CopiedBackupDto } from '../../../core/api/model/copiedBackupDto';
import type { CopiedChoiceDto } from '../../../core/api/model/copiedChoiceDto';
import type { DataChoiceDto } from '../../../core/api/model/dataChoiceDto';
import type { OfferedBackupDto } from '../../../core/api/model/offeredBackupDto';

export type Origin = Pick<DataChoiceDto, 'from' | 'fresh' | 'artifactId' | 'at'>;
export type OriginChoice = ChosenDataDto;
export type FilledFrom = CopiedBackupDto;
export type OfferedBackup = OfferedBackupDto;

/** Only what is said of it: the API refuses an empty value. */
export const originOf = ({ from, fresh, artifactId, at }: Origin): Origin => ({
  ...(from ? { from } : {}),
  ...(fresh ? { fresh } : {}),
  ...(artifactId ? { artifactId } : {}),
  ...(at ? { at } : {}),
});

/** The last backup that can be brought to a moment. The very last before it may be one that cannot. */
export const backupBefore = (
  backups: readonly OfferedBackup[],
  at: string,
): OfferedBackup | undefined =>
  backups.find((b) => b.moments && Date.parse(b.takenAt) <= Date.parse(at));

/** What keeps a person from a backup that is there, or from a new one, said once. An older API gives no reasons. */
export function whyNoBackup({ origins, noBackups, newBackup }: OriginChoice): string[] {
  if (!origins.includes('backup')) return [];
  const isNewRefused = newBackup?.possible === false;
  const said = [noBackups?.reason, isNewRefused ? newBackup.reason : undefined];
  return [...new Set(said.filter((reason) => !!reason) as string[])];
}

export function exactly(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'medium' });
}

/** What moment the copied data is of. Null when that is not known: the plan then says what is wrong. */
export function momentOfData(
  { use, from, fresh }: OriginChoice,
  backup: FilledFrom | null | undefined,
): string | null {
  if (use !== 'copy') return null;
  if (from !== 'backup') return 'As it is in the original now';
  if (fresh) return 'As it will be in a new backup, which is taken first';
  if (!backup) return null;
  const { takenAt, dataAt } = backup;
  return Date.parse(takenAt) === Date.parse(dataAt)
    ? `As it was on ${exactly(dataAt)}, when the backup was taken`
    : `As it was on ${exactly(dataAt)}, from the backup of ${exactly(takenAt)}`;
}

/** Of a copy that is there: the moment its data is of, when it comes from a backup. */
export function momentCopied(choices: readonly CopiedChoiceDto[], component: string): string {
  const choice = choices.find((c) => c.component === component);
  if (choice?.from !== 'backup') return '';
  const at = choice.at ?? choice.takenAt;
  if (at) return `. It comes from a backup, and is as it was on ${exactly(at)}`;
  return choice.fresh ? '. It comes from a new backup, which is taken first' : '';
}

/** What a field for a local date and time holds. */
export function localTime(iso: string | undefined): string {
  if (!iso) return '';
  const at = new Date(iso);
  return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 19);
}
