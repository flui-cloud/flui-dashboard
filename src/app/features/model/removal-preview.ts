import type { DeleteApplicationResponseDto } from '../../core/api/model/deleteApplicationResponseDto';
import type { RemovalPreview } from '../service/application.service';

/** What a removal takes with it, and why the rest stays. */
export interface RemovalOutcome {
  removed: string[];
  kept: string[];
}

/** An API from before removals took an application's own databases with it. */
export function knowsServices(preview: RemovalPreview): boolean {
  return preview.keptNote !== undefined;
}

/**
 * The databases and services a person was shown, for the API to hold the
 * removal to: one that appeared since is left alone. Undefined for an API that
 * reports none; empty when there were none.
 */
export function shownServices(preview: RemovalPreview): string | undefined {
  if (!knowsServices(preview)) return undefined;
  return (preview.snapshotOffer ?? [])
    .map((service) => service.installId)
    .filter((id): id is string => !!id)
    .join(',');
}

const named = (name: string, block: string): string => `${name} (${block})`;

export function outcomeOf(
  response:
    | Partial<Pick<DeleteApplicationResponseDto, 'servicesRemoved' | 'servicesKept'>>
    | null
    | undefined,
): RemovalOutcome {
  return {
    removed: (response?.servicesRemoved ?? []).map((s) => named(s.name, s.block)),
    kept: (response?.servicesKept ?? []).map((s) => s.reason),
  };
}

/** What a person was shown, for an API that answers the removal of a catalog install without the list. */
export function outcomeShown(preview: RemovalPreview): RemovalOutcome {
  if (!knowsServices(preview)) return { removed: [], kept: [] };
  return {
    removed: (preview.snapshotOffer ?? []).map((s) => named(s.serviceName, s.block)),
    kept: preview.keptNote ? [preview.keptNote] : [],
  };
}

/** Empty when nothing but the application itself was concerned. */
export function outcomeText({ removed, kept }: RemovalOutcome): string {
  const go = removed.length > 1 ? 'go' : 'goes';
  const gone = removed.length ? `${removed.join(', ')} ${go} with it.` : '';
  return [gone, ...kept].filter(Boolean).join(' ');
}
