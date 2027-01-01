import type { ClusterModelsDto } from '../../../core/api/model/clusterModelsDto';
import type { ModelAccessDto } from '../../../core/api/model/modelAccessDto';
import type { ModelSourceDto } from '../../../core/api/model/modelSourceDto';
import type { ModelUseDto } from '../../../core/api/model/modelUseDto';
import type { StatusTone } from '../../../ui/primitives/status';
import { countryName } from './countries';

export interface Said {
  readonly tone: StatusTone;
  readonly label: string;
}

export interface Choice {
  /** As the API names it: `mistral/open-large`. */
  readonly id: string;
  readonly name: string;
  readonly from: string;
  readonly goes: string;
  readonly stays: boolean;
}

export const grouped = (n: number): string => n.toLocaleString('en-US');

export const shortName = (model: string): string => model.slice(model.indexOf('/') + 1);

export const sourceOf = (
  model: string,
  sources: readonly ModelSourceDto[],
): ModelSourceDto | undefined => sources.find((source) => source.models.includes(model));

/** `Mistral / open-large`, or the name alone when nobody offers it any more. */
export function fullName(model: string, sources: readonly ModelSourceDto[]): string {
  const source = sourceOf(model, sources);
  return source ? `${source.label} / ${shortName(model)}` : model;
}

export const staysHere = (source: ModelSourceDto): boolean => source.kind === 'application';

export function goesTo(source: ModelSourceDto): string {
  if (staysHere(source)) return 'Stays on this cluster';
  return source.country ? `Sent to ${countryName(source.country)}` : 'Country not declared';
}

/** Where what is asked ends up, in a table that has the room to say it whole. */
export function asked(source: ModelSourceDto): Said {
  if (staysHere(source)) return { tone: 'success', label: 'Stays on this cluster' };
  return source.country
    ? { tone: 'neutral', label: `Sent to ${countryName(source.country)}` }
    : { tone: 'warning', label: 'Sent out, country not declared' };
}

export function choicesOf(
  sources: readonly ModelSourceDto[],
  given: readonly string[] = [],
): Choice[] {
  const offered = sources.flatMap((source) =>
    source.models.map((id) => ({
      id,
      name: shortName(id),
      from: staysHere(source) ? `${source.label}, on this cluster` : source.label,
      goes: goesTo(source),
      stays: staysHere(source),
    })),
  );
  const known = new Set(offered.map((choice) => choice.id));
  const gone = given
    .filter((id) => !known.has(id))
    .map((id) => ({
      id,
      name: id,
      from: 'Nothing answers for it now',
      goes: '',
      stays: true,
    }));
  return [...gone, ...offered];
}

/** Said once for all the models that leave, and not at all when none does. */
export function leavesFor(
  models: readonly string[],
  sources: readonly ModelSourceDto[],
): string | null {
  const outside = sources.filter(
    (source) => !staysHere(source) && source.models.some((model) => models.includes(model)),
  );
  if (!outside.length) return null;
  const named = [
    ...new Set(
      outside.filter((source) => source.country).map((source) => countryName(source.country!)),
    ),
  ];
  const places = [
    ...named,
    ...(outside.some((source) => !source.country) ? ['a country nobody declared'] : []),
  ];
  const last = places.pop()!;
  return `What it asks is sent to ${places.length ? `${places.join(', ')} and ${last}` : last}`;
}

export const atItsLimit = (access: ModelAccessDto): boolean =>
  !!access.tokensPerMonth && (access.usedThisMonth ?? 0) >= access.tokensPerMonth;

export function stateOf(access: ModelAccessDto, gateway?: ClusterModelsDto['gateway']): Said {
  if (gateway === 'failed') return { tone: 'error', label: 'Not working' };
  if (access.state === 'waiting' && access.reason)
    return { tone: 'warning', label: 'Trying again' };
  if (access.state === 'waiting') return { tone: 'progress', label: 'Being prepared' };
  if (access.state === 'failed') return { tone: 'error', label: 'Not working' };
  if (atItsLimit(access)) return { tone: 'warning', label: 'At its limit' };
  if (access.reason) return { tone: 'warning', label: 'Some do not answer' };
  return { tone: 'success', label: 'Ready' };
}

export const usedBy = (source: ModelSourceDto, models: ClusterModelsDto): number =>
  models.applications.filter((access) =>
    access.models.some((model) => source.models.includes(model)),
  ).length;

/** The last day of the month that is counted, in the time the gateway counts in. */
export function lastDay(endsAt: string | null | undefined): string | null {
  if (!endsAt) return null;
  return new Date(new Date(endsAt).getTime() - 1).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

export function monthAside(access: ModelAccessDto): string {
  const day = lastDay(access.monthEndsAt);
  const most = access.tokensPerMonth ? `of ${grouped(access.tokensPerMonth)} tokens` : 'tokens';
  return day ? `${most}, until ${day}` : most;
}

export function usedPercent(access: ModelAccessDto): number | null {
  if (!access.tokensPerMonth || access.usedThisMonth == null) return null;
  return Math.min(100, Math.round((access.usedThisMonth / access.tokensPerMonth) * 100));
}

export function requestsText(use: readonly ModelUseDto[]): string {
  const requests = use.reduce((sum, model) => sum + model.requests, 0);
  const failed = use.reduce((sum, model) => sum + model.failed, 0);
  if (!requests) return 'Nothing asked yet';
  const said = requests === 1 ? '1 request' : `${grouped(requests)} requests`;
  return failed ? `${said}, ${grouped(failed)} not answered` : said;
}

/** A whole number however it is written, null for none, undefined when it is not one. */
export function amount(text: string, least: number): number | null | undefined {
  const typed = text.trim();
  if (!typed) return null;
  if (!/^(\d+|\d{1,3}([ ,.']\d{3})+)$/.test(typed)) return undefined;
  const value = Number(typed.replace(/\D/g, ''));
  return Number.isSafeInteger(value) && value >= least ? value : undefined;
}
