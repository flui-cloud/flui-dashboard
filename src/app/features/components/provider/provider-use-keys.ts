import { HttpErrorResponse } from '@angular/common/http';
import { DatabaseHoldingOldKeyDto, StorageKeyDestinationDto } from '../../../core/api';
import type { StatusTone } from '../../../ui/primitives/status';
import type { KeyedProvider } from '../../service/provider-use-keys.service';
import { formatDateTime } from './provider-presentation';

export interface UseKeyField {
  readonly key: 'apiKey' | 'accessKey' | 'secretKey' | 'region';
  readonly label: string;
  readonly secret: boolean;
  readonly options?: readonly { readonly value: string; readonly label: string }[];
}

const PAIR: readonly UseKeyField[] = [
  { key: 'accessKey', label: 'Access key ID', secret: false },
  { key: 'secretKey', label: 'Secret key', secret: true },
];

const HETZNER_REGION: UseKeyField = {
  key: 'region',
  label: 'Region for new backups',
  secret: false,
  options: [
    { value: 'nbg1', label: 'Nuremberg (nbg1)' },
    { value: 'fsn1', label: 'Falkenstein (fsn1)' },
    { value: 'hel1', label: 'Helsinki (hel1)' },
  ],
};

export function dnsKeyFields(provider: KeyedProvider): readonly UseKeyField[] {
  return provider === 'hetzner' ? [{ key: 'apiKey', label: 'API token', secret: true }] : PAIR;
}

export function storageKeyFields(provider: KeyedProvider): readonly UseKeyField[] {
  return provider === 'hetzner' ? [...PAIR, HETZNER_REGION] : PAIR;
}

/** The API's own words, without the sentences that only name a command to type. */
export function wordsForAPerson(text: string | undefined): string {
  return (text ?? '')
    .split(/(?<=\.)\s+/)
    .filter((sentence) => !sentence.includes('`flui '))
    .join(' ')
    .trim();
}

/** An API without this route, or a person who may not read it: there is nothing to show. */
export function hasNoSuchKey(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 404 || error.status === 403);
}

const UNANSWERED = new Set([0, 502, 503, 504]);

/** Trying a key takes minutes: an answer that never came says nothing about the work. */
export function useKeyErrorText(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) return 'Something went wrong. Try again.';
  if (UNANSWERED.has(error.status)) {
    return 'Flui did not answer in time, and may still be working. Reload the page in a few minutes to see which key is in use.';
  }
  if (error.status === 403) return 'You may not change the keys of this installation.';
  const said = (error.error as { message?: unknown } | null)?.message;
  const text = Array.isArray(said) ? said.map(String).join(' ') : said;
  return (typeof text === 'string' && wordsForAPerson(text)) || 'Something went wrong. Try again.';
}

export const HELD_KEY: Record<
  StorageKeyDestinationDto['key'],
  { tone: StatusTone; label: string }
> = {
  storage: { tone: 'success', label: 'Storage key' },
  account: { tone: 'neutral', label: 'Account key' },
  previous: { tone: 'warning', label: 'A key since replaced' },
  own: { tone: 'neutral', label: 'A key given for it alone' },
};

export function databaseSentence(database: DatabaseHoldingOldKeyDto): string {
  if (!database.enabled) return `${database.name}: until its paused backups are resumed`;
  const next = database.nextRunAt ? `, next one ${formatDateTime(database.nextRunAt)}` : '';
  return `${database.name}: until its next successful backup${next}`;
}

export function countOf(many: number, one: string, more = `${one}s`): string {
  return `${many} ${many === 1 ? one : more}`;
}
